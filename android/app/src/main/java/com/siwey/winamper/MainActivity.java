package com.siwey.winamper;

import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

/**
 * 主 Activity。
 *
 * 除了 Capacitor 默认行为外，这里做三件事：
 *  1. WebView 字号跟随系统「显示大小 / 字体大小」（fontScale）。
 *  2. 允许无手势自动播放音频（Web Audio / media 元素）。
 *  3. 横屏自动全屏：横屏时铺满整块屏幕，状态栏不再占位，竖屏时原样恢复。
 *     策略由 BuildConfig.EDGE_TO_EDGE 决定（见 gradle.properties 的 winamper.edgeToEdge）：
 *       true  -> 边到边：窗口铺满，状态栏/导航栏悬浮在内容之上；
 *       false -> 沉浸式：直接隐藏状态栏与导航栏。
 *     之所以默认选边到边：沉浸式在部分 ROM 上会触发「旋转→隐藏→视口变化→重排」的抖动，
 *     边到边只改绘制区域、不改视口尺寸，旋转过程稳定，页面横幅也只是被状态栏轻微压住顶部留白。
 */
public class MainActivity extends BridgeActivity {

    private static final String TAG = "Winamper";
    /** 非全屏时状态栏颜色：与页面顶部底色一致，避免浅色/深色主题切换时出现突兀色块。 */
    private static final int STATUS_BAR_COLOR = 0xFF0B0F18;

    /** 上一次应用过的全屏状态，用于跳过重复的 window 设置（旋转时 onConfigurationChanged 会多次回调）。 */
    private Boolean lastFullscreen = null;

    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        // ⚠️ 插件必须在 super.onCreate() 之前注册：
        //    Capacitor 在 super.onCreate 里构建 Bridge 并收集插件清单，之后注册的会被静默丢弃，
        //    这正是 v1.5.0/1.5.1 锁屏控制不生效的原因。
        registerPlugin(MusicPlugin.class);
        registerPlugin(UpdatePlugin.class);   // 一键更新（查版本 + 下载安装）
        registerPlugin(BluetoothPlugin.class); // 蓝牙断开暂停 / 重连续播（v1.7.0）
        registerPlugin(HttpPlugin.class);      // 原生 HTTP GET：排行榜接口绕开 WebView 跨域（v1.8.15）
        super.onCreate(savedInstanceState);
        // v1.9.33：原生代理层（QQ 官方搜索 + mid 真 FLAC + 酷狗原唱 + Range 流式音频），
        // 在 WebView 同源路径上拦截，彻底绕开 CORS 与混合内容限制。
        if (bridge != null) {
            bridge.setWebViewClient(new NativeProxyClient(bridge));
        }
        // Android 13+ 通知栏权限：锁屏媒体控制的通知需要它才显示（拒绝也不影响播放本身）
        if (Build.VERSION.SDK_INT >= 33) {
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 4711);
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        if (bridge == null || bridge.getWebView() == null) return;

        // 跟随系统字体大小设置：把系统 fontScale 换算成 WebView 的 textZoom
        float fontScale = getResources().getConfiguration().fontScale;
        bridge.getWebView().getSettings().setTextZoom(Math.round(fontScale * 100));

        // 直接播放音频：让 Web Audio 在无用户手势时也能启动
        bridge.getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);

        // 页面每次回到前台重新算一遍（用户可能在这期间改了系统字体/旋转过屏幕）
        applyFullscreenIfNeeded();

    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        // manifest 里已声明 configChanges="orientation|screenSize|..."，
        // 所以旋转不会重建 Activity、WebView 也不会重新加载页面 —— 这里只调整窗口装饰即可。
        applyFullscreenIfNeeded();
    }

    /**
     * 是否隐藏系统栏（状态栏/导航栏）。
     * ★ 竖屏主页必须显示状态栏（时间/电量/信号那条）—— 用户明确要求「信息栏放出来，不用隐去」。
     *   原先这里无条件返回 true，导致竖屏也走隐藏分支，状态栏被藏掉。
     * 横屏仍保持全屏（隐藏系统栏），让频谱拿到整屏高度。
     */
    private boolean shouldBeFullscreen(Configuration cfg) {
        return cfg.orientation == Configuration.ORIENTATION_LANDSCAPE;
    }

    private void applyFullscreenIfNeeded() {
        Configuration cfg = getResources().getConfiguration();
        boolean fs = shouldBeFullscreen(cfg);
        if (lastFullscreen != null && lastFullscreen == fs) return;
        lastFullscreen = fs;

        if (BuildConfig.EDGE_TO_EDGE) {
            applyEdgeToEdge(fs);
        } else {
            applyImmersive(fs);
        }
        // 让 WebView 重新量一次：页面里用 100% / 100vh 的布局依赖视口高度
        WebView wv = (bridge != null) ? bridge.getWebView() : null;
        if (wv != null) {
            wv.requestLayout();
        }
    }

    /** 边到边：窗口铺满整块屏幕，系统栏悬浮在内容之上（旋转时视口尺寸稳定，不抖动）。 */
    private void applyEdgeToEdge(boolean landscape) {
        Window w = getWindow();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            // 只有横屏铺满整屏；竖屏让窗口正常地落在状态栏下方（不重叠），
            // 这样既不会有「状态栏 + 额外留白」的叠加，内容也紧贴状态栏下沿。
            w.setDecorFitsSystemWindows(!landscape);
            if (landscape) {
                // 横屏：系统栏收起，页面拿到整屏高度（下滑可临时唤出）
                hideBarsApi30(w);
            } else {
                showBarsApi30(w);
            }
        } else {
            // Android 11 以下没有 setDecorFitsSystemWindows，用 SYSTEM_UI_FLAG 组合模拟
            int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE;
            if (landscape) {
                /* 横屏才让内容延伸到系统栏下方 */
                flags |= View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            }
            w.getDecorView().setSystemUiVisibility(flags);
        }

        // 横屏系统栏透明，让页面底色透上去；竖屏用深色底，与页面顶部同色，不突兀
        w.setStatusBarColor(landscape ? Color.TRANSPARENT : STATUS_BAR_COLOR);
        w.setNavigationBarColor(landscape ? Color.TRANSPARENT : Color.BLACK);
        setBarIconsLight(true);
    }

    /** 沉浸式：直接隐藏系统栏（Android 11 以下也可用）。 */
    private void applyImmersive(boolean fs) {
        Window w = getWindow();
        View decor = w.getDecorView();

        if (fs) {
            w.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                // 横屏时内容可以铺到刘海区域，否则刘海侧会留一条黑边
                WindowManager.LayoutParams lp = w.getAttributes();
                lp.layoutInDisplayCutoutMode =
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                w.setAttributes(lp);
            }
            decor.setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            w.setStatusBarColor(Color.TRANSPARENT);
            w.setNavigationBarColor(Color.TRANSPARENT);
            setBarIconsLight(true);
        } else {
            w.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = w.getAttributes();
                lp.layoutInDisplayCutoutMode =
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
                w.setAttributes(lp);
            }
            decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
            w.setStatusBarColor(STATUS_BAR_COLOR);
            w.setNavigationBarColor(Color.BLACK);
            setBarIconsLight(false);
        }
    }

    private void hideBarsApi30(Window w) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        WindowInsetsController c = w.getInsetsController();
        if (c == null) return;
        c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
        c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }

    private void showBarsApi30(Window w) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        WindowInsetsController c = w.getInsetsController();
        if (c == null) return;
        c.show(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
    }

    /**
     * 系统栏图标明暗。
     * light=true 表示图标用浅色（深底上白字）；light=false 表示图标用深色（浅底上黑字）。
     * 我们全屏时底色是深色，图标必须浅色，否则看不见。
     */
    private void setBarIconsLight(boolean light) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        Window w = getWindow();
        View decor = w.getDecorView();
        int flags = decor.getSystemUiVisibility();
        if (light) {
            // 清除 LIGHT_STATUS_BAR，即让状态栏图标回到浅色
            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        } else {
            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        }
        // 本应用所有皮肤都是深色底，状态栏图标统一用浅色，不跟随系统浅色模式
        decor.setSystemUiVisibility(flags);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                c.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS);
            }
        }
    }

    /**
     * 页面调用：临时唤出状态栏/导航栏几秒（比如下拉页面顶部时看一眼时间）。
     * 由 Capacitor 的 JS 桥暴露为 MainActivity.peekSystemBars()。
     */
    public void peekSystemBars() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Window w = getWindow();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    WindowInsetsController c = w.getInsetsController();
                    if (c != null) {
                        c.show(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                        // 3 秒后自动收起，回到全屏
                        w.getDecorView().postDelayed(new Runnable() {
                            @Override
                            public void run() {
                                hideBarsApi30(getWindow());
                            }
                        }, 3000);
                    }
                }
            }
        });
    }

    /** 供页面查询：当前横屏布局是否已经拿到整屏高度（可用于调试/兜底）。 */
    @SuppressWarnings("unused")
    public boolean isFullscreenMode() {
        return lastFullscreen != null && lastFullscreen;
    }

    /** 部分 ROM（如 MIUI）需要显式允许横屏铺到刘海，这里在创建时兜底声明一次。 */
    @SuppressWarnings("unused")
    private void ensureLandscapeAllowed() {
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
    }
}
