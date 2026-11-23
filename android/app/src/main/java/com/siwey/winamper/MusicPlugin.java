package com.siwey.winamper;

import android.content.Intent;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 「锁屏/通知栏媒体控制」插件。
 *
 * JS 端用法（经 window.__nativeMusic 注入）：
 *   MusicPlugin.update({title, artist, playing, pos, dur, art})  同步媒体状态
 *   MusicPlugin.stop()                                           收起通知、停服务
 *   addListener('musicAction', e => e.action)                     接收 play/pause/prev/next
 */
@CapacitorPlugin(name = "MusicPlugin")
public class MusicPlugin extends Plugin {

    private static MusicPlugin self = null;

    @Override
    public void load() {
        self = this;
    }

    static void emit(String action) { emit(action, 0); }

    /** action: play/pause/next/prev/seek；seek 时 pos 为目标位置（毫秒）。 */
    static void emit(String action, long pos) {
        final MusicPlugin p = self;
        if (p == null || p.bridge == null || p.bridge.getActivity() == null) return;
        final JSObject data = new JSObject();
        data.put("action", action);
        data.put("pos", pos);
        p.bridge.getActivity().runOnUiThread(new Runnable() {
            @Override public void run() { p.notifyListeners("musicAction", data); }
        });
    }

    @PluginMethod
    public void update(PluginCall call) {
        String title  = call.getString("title", "");
        String artist = call.getString("artist", "");
        boolean playing = call.getBoolean("playing", false);
        double pos = call.getDouble("pos", 0d);
        double dur = call.getDouble("dur", 0d);
        String art = call.getString("art", "");

        MusicService svc = MusicService.get();
        if (svc != null) {
            svc.applyUpdate(title, artist, playing, (long) pos, (long) dur, art);
        } else {
            Intent it = new Intent(getContext(), MusicService.class)
                    .setAction(MusicService.ACTION_UPDATE)
                    .putExtra(MusicService.EXTRA_TITLE, title)
                    .putExtra(MusicService.EXTRA_ARTIST, artist)
                    .putExtra(MusicService.EXTRA_PLAYING, playing)
                    .putExtra(MusicService.EXTRA_POS, (long) pos)
                    .putExtra(MusicService.EXTRA_DUR, (long) dur)
                    .putExtra(MusicService.EXTRA_ART, art == null ? "" : art);
            if (Build.VERSION.SDK_INT >= 26) {
                getContext().startForegroundService(it);
            } else {
                getContext().startService(it);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        MusicService svc = MusicService.get();
        if (svc != null) {
            Intent it = new Intent(getContext(), MusicService.class).setAction(MusicService.ACTION_STOP);
            getContext().startService(it);
        }
        call.resolve();
    }
}
