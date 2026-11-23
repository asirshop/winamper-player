package com.siwey.winamper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * 「通用 HTTP GET」插件（v1.8.15，为排行榜而加）：
 *
 *   get({ url })  ->  { text: "响应体字符串" }   失败时 text 为空串
 *
 * 为什么需要它：WebView 里的 fetch 受 CORS 限制，而网易云/酷狗的榜单接口
 * 都不返回 Access-Control-Allow-Origin 头，网页里直连必被拦。
 * 原生侧用 HttpURLConnection 请求就没有跨域一说，最稳、不依赖第三方代理。
 * 网页版（无原生环境）会自动退回「直连 → 公共代理」链路，由 JS 侧处理。
 */
@CapacitorPlugin(name = "HttpPlugin")
public class HttpPlugin extends Plugin {

    private static final int CONNECT_TIMEOUT = 12000;
    private static final int READ_TIMEOUT = 15000;
    private static final int MAX_BODY = 8 * 1024 * 1024;   // 8MB 上限：榜单 JSON 远用不了这么多

    @PluginMethod
    public void get(final PluginCall call) {
        final String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("url required");
            return;
        }
        // 一次一个线程足够：排行榜是低频操作（一天一取，还有本地缓存挡着）
        new Thread(new Runnable() {
            @Override public void run() {
                String body = httpGet(url);
                JSObject ret = new JSObject();
                ret.put("text", body == null ? "" : body);
                ret.put("ok", body != null);
                call.resolve(ret);
            }
        }).start();
    }

    /** 简单 GET，带榜单接口需要的 UA/Referer；任何异常都返回 null，不抛出。 */
    private static String httpGet(String url) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(CONNECT_TIMEOUT);
            c.setReadTimeout(READ_TIMEOUT);
            c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent",
                    "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36");
            // 网易云部分接口看 Referer，带上网页版的值最保险；酷狗不介意
            c.setRequestProperty("Referer", "https://music.163.com/");
            c.setRequestProperty("Accept", "application/json, text/plain, */*");
            int code = c.getResponseCode();
            if (code != 200) return null;
            InputStream in = new BufferedInputStream(c.getInputStream());
            java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n, total = 0;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > MAX_BODY) { in.close(); return null; }
                bo.write(buf, 0, n);
            }
            in.close();
            return new String(bo.toByteArray(), StandardCharsets.UTF_8);
        } catch (Throwable t) {
            return null;
        } finally {
            if (c != null) try { c.disconnect(); } catch (Throwable ignored) {}
        }
    }
}
