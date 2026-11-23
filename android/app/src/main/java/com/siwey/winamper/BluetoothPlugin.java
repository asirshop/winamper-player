package com.siwey.winamper;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothHeadset;
import android.bluetooth.BluetoothProfile;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 「蓝牙耳机/音箱」场景插件（v1.7.0）。
 *
 * 解决的问题：
 *  · 蓝牙耳机摘下 / 走出范围 / 车机熄火 → 音频自动改走手机外放，很尴尬；
 *  · 蓝牙重新连上后又得手动去点播放。
 *
 * 做法：监听音频路由的变化（A2DP 连接/断开、AUDIO_BECOMING_NOISY、有线耳机插拔），
 * 只在「原本走蓝牙/耳机、现在掉了」和「原本掉着、现在蓝牙回来了」这两个关键时刻通知 JS，
 * 由 JS 决定暂停还是续播 —— 这样判断逻辑留在页面里，跟播放状态、用户是否手动暂停解耦。
 *
 * 事件：bluetoothEvent
 *   { type: "disconnected" }  蓝牙/耳机断开（含拔线、AUDIO_BECOMING_NOISY）
 *   { type: "connected", name: "小度音箱" }  蓝牙重新连上
 */
@CapacitorPlugin(name = "BluetoothPlugin")
public class BluetoothPlugin extends Plugin {

    private static BluetoothPlugin self = null;

    private AudioManager am;
    private BroadcastReceiver receiver;
    private final Handler handler = new Handler(Looper.getMainLooper());

    /** 上一次是否处于「外接音频设备」状态，用来判断状态翻转 */
    private boolean lastExternal = false;
    /** 是否曾经连过外设（没连过就没必要谈「重连」） */
    private boolean everHadExternal = false;

    @Override
    public void load() {
        self = this;
        am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        lastExternal = isExternalRoute();

        receiver = new BroadcastReceiver() {
            @Override public void onReceive(Context ctx, Intent intent) {
                String a = intent.getAction();
                if (a == null) return;
                if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(a)) {
                    /* 拔耳机 / 蓝牙掉线：系统明确告知声音即将改走外放 */
                    onRouteChanged(true);
                } else if (AudioManager.ACTION_HEADSET_PLUG.equals(a)) {
                    int state = intent.getIntExtra("state", 0);
                    onRouteChanged(state != 1);
                } else if (BluetoothAdapter.ACTION_CONNECTION_STATE_CHANGED.equals(a)
                        || BluetoothAdapter.ACTION_STATE_CHANGED.equals(a)) {
                    /* 连上/断开后路由表有几十毫秒延迟，稍等一下再读 */
                    handler.postDelayed(new Runnable() {
                        @Override public void run() { onRouteChanged(false); }
                    }, 700);
                }
            }
        };

        IntentFilter f = new IntentFilter();
        f.addAction(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        f.addAction(AudioManager.ACTION_HEADSET_PLUG);
        f.addAction(BluetoothAdapter.ACTION_CONNECTION_STATE_CHANGED);
        f.addAction(BluetoothAdapter.ACTION_STATE_CHANGED);
        try { getContext().registerReceiver(receiver, f); } catch (Throwable ignored) { }
    }

    /** 当前音频是否走「非手机外放」的路由（蓝牙 / 有线耳机 / USB）。 */
    private boolean isExternalRoute() {
        try {
            if (am == null) am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return false;
            @SuppressWarnings("deprecation")
            boolean a2dp = am.isBluetoothA2dpOn();
            @SuppressWarnings("deprecation")
            boolean sco = am.isBluetoothScoOn();
            @SuppressWarnings("deprecation")
            boolean wired = am.isWiredHeadsetOn();
            return a2dp || sco || wired;
        } catch (Throwable t) {
            return false;
        }
    }

    /**
     * @param noisy 是否是「声音即将外放」这类明确事件（拔线/掉线），这种不必再比对路由
     */
    private void onRouteChanged(boolean noisy) {
        boolean now = isExternalRoute();
        if (now) {
            /* 接上了：只有「之前没有外设、现在有」才算重连 */
            if (!lastExternal || !everHadExternal) {
                everHadExternal = true;
                lastExternal = true;
                emit("connected", currentDeviceName());
            } else {
                lastExternal = true;
            }
        } else {
            if (noisy || lastExternal) {
                lastExternal = false;
                emit("disconnected", "");
            }
        }
    }

    /** 尝试拿到当前蓝牙设备名（拿不到就返回空串，不影响功能）。 */
    private String currentDeviceName() {
        try {
            BluetoothAdapter ba = BluetoothAdapter.getDefaultAdapter();
            if (ba == null || !ba.isEnabled()) return "";
            @SuppressWarnings("deprecation")
            java.util.Set<BluetoothDevice> bonded = ba.getBondedDevices();
            /* 没有 BLUETOOTH_CONNECT 权限时遍历会抛异常，这里整体兜住 */
            if (bonded != null) {
                for (BluetoothDevice d : bonded) {
                    if (d == null) continue;
                    if (ba.getProfileConnectionState(BluetoothProfile.HEADSET) == BluetoothProfile.STATE_CONNECTED
                            || ba.getProfileConnectionState(BluetoothProfile.A2DP) == BluetoothProfile.STATE_CONNECTED) {
                        return d.getName() == null ? "" : d.getName();
                    }
                }
            }
        } catch (Throwable ignored) { }
        return "";
    }

    private void emit(String type, String name) {
        final BluetoothPlugin p = self;
        if (p == null || p.bridge == null) return;
        final JSObject data = new JSObject();
        data.put("type", type);
        data.put("name", name == null ? "" : name);
        handler.post(new Runnable() {
            @Override public void run() {
                try { p.notifyListeners("bluetoothEvent", data); } catch (Throwable ignored) { }
            }
        });
    }

    /** 页面启动时问一次：现在是否连着外设（决定要不要启用「断开即暂停」）。 */
    @PluginMethod
    public void getState(PluginCall call) {
        JSObject r = new JSObject();
        r.put("external", isExternalRoute());
        r.put("name", currentDeviceName());
        call.resolve(r);
    }

    @Override
    protected void handleOnDestroy() {
        if (receiver != null) {
            try { getContext().unregisterReceiver(receiver); } catch (Throwable ignored) { }
            receiver = null;
        }
        self = null;
        super.handleOnDestroy();
    }
}
