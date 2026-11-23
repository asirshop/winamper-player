package com.siwey.winamper;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.core.app.NotificationCompat;

/**
 * 前台媒体服务：锁屏 / 通知栏媒体控制。
 *
 * 工作方式：
 *  · JS 通过 MusicPlugin 把「歌名/歌手/是否在播/进度」发进来，服务更新 MediaSession + 通知；
 *  · 用户在锁屏/通知栏点 播放/暂停/上一首/下一首，服务通过插件回调给 JS 执行真实操作；
 *  · 前台服务保证 WebView 的音频在后台/锁屏时不被系统冻结。
 */
public class MusicService extends Service {

    static final String CHANNEL_ID = "winamper_playback";
    static final int NOTIF_ID = 4711;

    static final String ACTION_UPDATE = "com.siwey.winamper.UPDATE";
    static final String ACTION_PLAY   = "com.siwey.winamper.PLAY";
    static final String ACTION_PAUSE  = "com.siwey.winamper.PAUSE";
    static final String ACTION_PREV   = "com.siwey.winamper.PREV";
    static final String ACTION_NEXT   = "com.siwey.winamper.NEXT";
    static final String ACTION_STOP   = "com.siwey.winamper.STOP";

    static final String EXTRA_TITLE   = "title";
    static final String EXTRA_ARTIST  = "artist";
    static final String EXTRA_PLAYING = "playing";
    static final String EXTRA_POS     = "pos";
    static final String EXTRA_DUR     = "dur";
    static final String EXTRA_ART     = "art";     /* base64 JPEG/PNG，可为空 */

    private static MusicService instance = null;

    private MediaSessionCompat session;
    private String curTitle = "", curArtist = "";
    private boolean curPlaying = false;
    private long curPos = 0, curDur = 0;
    private Bitmap curArt = null;

    private final Handler handler = new Handler(Looper.getMainLooper());

    public static MusicService get() { return instance; }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        createChannel();
        session = new MediaSessionCompat(this, "WinamperSession");
        session.setFlags(MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS
                | MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setCallback(new MediaSessionCompat.Callback() {
            @Override public void onPlay()  { MusicPlugin.emit("play", 0); }
            @Override public void onPause() { MusicPlugin.emit("pause", 0); }
            @Override public void onSkipToNext()     { MusicPlugin.emit("next", 0); }
            @Override public void onSkipToPrevious() { MusicPlugin.emit("prev", 0); }
            @Override public void onSeekTo(long pos) { MusicPlugin.emit("seek", pos); }
            @Override public void onStop() {
                MusicPlugin.emit("pause", 0);
                stopForeground(true);
                stopSelf();
            }
        });
        session.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = (intent != null) ? intent.getAction() : null;
        if (action == null) action = ACTION_UPDATE;

        switch (action) {
            case ACTION_PLAY:  MusicPlugin.emit("play");  return START_NOT_STICKY;
            case ACTION_PAUSE: MusicPlugin.emit("pause"); return START_NOT_STICKY;
            case ACTION_PREV:  MusicPlugin.emit("prev");  return START_NOT_STICKY;
            case ACTION_NEXT:  MusicPlugin.emit("next");  return START_NOT_STICKY;
            case ACTION_STOP:
                MusicPlugin.emit("pause");
                stopForeground(true);
                stopSelf();
                return START_NOT_STICKY;
            default: break;   /* ACTION_UPDATE */
        }

        curTitle  = intent.getStringExtra(EXTRA_TITLE);
        curArtist = intent.getStringExtra(EXTRA_ARTIST);
        curPlaying = intent.getBooleanExtra(EXTRA_PLAYING, false);
        curPos = intent.getLongExtra(EXTRA_POS, 0);
        curDur = intent.getLongExtra(EXTRA_DUR, 0);
        String art = intent.getStringExtra(EXTRA_ART);
        if (art != null && art.length() > 0) {
            try {
                Bitmap bmp = BitmapFactory.decodeStream(new java.io.ByteArrayInputStream(
                        android.util.Base64.decode(art, android.util.Base64.DEFAULT)));
                if (bmp != null) curArt = bmp;
            } catch (Throwable ignored) { }
        }

        updateSession();
        Notification n = buildNotification();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, n);
        }
        if (!curPlaying) {
            /* 暂停状态不必一直挂着前台服务；通知保留，但允许系统回收 */
            if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_DETACH);
            else stopForeground(false);
        }
        return START_NOT_STICKY;
    }

    private void updateSession() {
        MediaMetadataCompat.Builder mb = new MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, curTitle == null ? "WINAMPER" : curTitle)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, curArtist == null ? "" : curArtist);
        if (curDur > 0) mb.putLong(MediaMetadataCompat.METADATA_KEY_DURATION, curDur);
        if (curArt != null) mb.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, curArt);
        session.setMetadata(mb.build());

        PlaybackStateCompat.Builder pb = new PlaybackStateCompat.Builder()
                .setActions(PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE
                        | PlaybackStateCompat.ACTION_PLAY_PAUSE | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
                        | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS | PlaybackStateCompat.ACTION_SEEK_TO
                        | PlaybackStateCompat.ACTION_STOP)
                .setState(curPlaying ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED,
                        curPos, curPlaying ? 1f : 0f);
        session.setPlaybackState(pb.build());
    }

    private Notification buildNotification() {
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pOpen = PendingIntent.getActivity(this, 0,
                open != null ? open : new Intent(), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(curTitle == null || curTitle.length() == 0 ? "WINAMPER 金玉版" : curTitle)
                .setContentText(curArtist == null ? "" : curArtist)
                .setContentIntent(pOpen)
                .setOnlyAlertOnce(true)
                .setOngoing(curPlaying)
                .setShowWhen(false)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .addAction(new NotificationCompat.Action(android.R.drawable.ic_media_previous, "prev",
                        pi(ACTION_PREV, 1)))
                .addAction(curPlaying
                        ? new NotificationCompat.Action(android.R.drawable.ic_media_pause, "pause", pi(ACTION_PAUSE, 2))
                        : new NotificationCompat.Action(android.R.drawable.ic_media_play, "play", pi(ACTION_PLAY, 2)))
                .addAction(new NotificationCompat.Action(android.R.drawable.ic_media_next, "next",
                        pi(ACTION_NEXT, 3)))
                .setStyle(new androidx.media.app.NotificationCompat.MediaStyle()
                        .setMediaSession(session.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));

        if (curArt != null) b.setLargeIcon(curArt);
        return b.build();
    }

    private PendingIntent pi(String action, int code) {
        Intent it = new Intent(this, MusicService.class).setAction(action);
        return PendingIntent.getService(this, code, it,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "音乐播放",
                    NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("锁屏与通知栏的播放控制");
            ch.setShowBadge(false);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    /** JS 主动同步进度时走这里（插件持有实例转发，避免每次都起 Service intent）。 */
    void applyUpdate(String title, String artist, boolean playing, long pos, long dur, String art) {
        curTitle = title; curArtist = artist; curPlaying = playing; curPos = pos; curDur = dur;
        if (art != null && art.length() > 0) {
            try {
                Bitmap bmp = BitmapFactory.decodeStream(new java.io.ByteArrayInputStream(
                        android.util.Base64.decode(art, android.util.Base64.DEFAULT)));
                if (bmp != null) curArt = bmp;
            } catch (Throwable ignored) { }
        }
        handler.post(new Runnable() {
            @Override public void run() {
                updateSession();
                Notification n = buildNotification();
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.notify(NOTIF_ID, n);
            }
        });
    }

    @Override
    public void onDestroy() {
        if (session != null) { try { session.release(); } catch (Throwable ignored) {} }
        instance = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
