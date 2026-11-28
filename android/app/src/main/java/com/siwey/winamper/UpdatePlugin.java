package com.siwey.winamper;

import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * 「一键更新」插件：
 *   checkLatest()      —— 查 Gitee 最新 Release（版本号 + APK 下载地址 + 更新说明）
 *   downloadAndInstall —— 下载 APK 到应用专属目录（带进度回调），完成后拉起系统安装器
 *
 * 说明：下载走应用自己的网络栈（不走 WebView），能拿到真实进度；
 *       安装走 FileProvider + ACTION_VIEW，首次会引导用户开「允许安装未知应用」。
 */
@CapacitorPlugin(name = "UpdatePlugin")
public class UpdatePlugin extends Plugin {

    /* GitHub 账号封禁后改用 Gitee 公开 API，字段 tag_name/body/assets 与 GitHub 一致，解析逻辑不变。
       公开仓库无需 token，响应带 ACAO:*，原生层直连也不受跨域限制。 */
    private static final String API_LATEST =
            "https://gitee.com/api/v5/repos/siwey/winamper-player/releases/latest";

    @PluginMethod
    public void checkLatest(final PluginCall call) {
        new Thread(new Runnable() {
            @Override public void run() {
                HttpURLConnection c = null;
                try {
                    c = (HttpURLConnection) new URL(API_LATEST).openConnection();
                    c.setConnectTimeout(10000);
                    c.setReadTimeout(15000);
                    c.setRequestProperty("Accept", "application/json");
                    c.setRequestProperty("User-Agent", "winamper-player");
                    int code = c.getResponseCode();
                    if (code != 200) throw new Exception("HTTP " + code);
                    InputStream in = new BufferedInputStream(c.getInputStream());
                    java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                    in.close();
                    String body = new String(bo.toByteArray(), StandardCharsets.UTF_8);
                    String ver = jsonStr(body, "tag_name");
                    String notes = jsonStr(body, "body");
                    String apkUrl = "";
                    /* assets 里找第一个 .apk 下载链接 */
                    int ai = body.indexOf("\"browser_download_url\"");
                    while (ai >= 0) {
                        String u = jsonStr(body.substring(ai), "browser_download_url");
                        if (u != null && u.toLowerCase().endsWith(".apk")) { apkUrl = u; break; }
                        ai = body.indexOf("\"browser_download_url\"", ai + 10);
                    }
                    if (ver == null || apkUrl.length() == 0) throw new Exception("Release 数据不完整");
                    JSObject r = new JSObject();
                    r.put("version", ver.startsWith("v") ? ver.substring(1) : ver);
                    r.put("notes", notes == null ? "" : notes);
                    r.put("url", apkUrl);
                    call.resolve(r);
                } catch (Exception e) {
                    call.reject((e.getMessage() == null ? "网络错误" : e.getMessage()));
                } finally {
                    if (c != null) try { c.disconnect(); } catch (Throwable ignored) {}
                }
            }
        }).start();
    }

    @PluginMethod
    public void downloadAndInstall(final PluginCall call) {
        final String url = call.getString("url", "");
        if (url.length() == 0) { call.reject("缺少下载地址"); return; }
        call.resolve();     /* 结果通过 progress / done / error 事件回报 */
        new Thread(new Runnable() {
            @Override public void run() {
                HttpURLConnection c = null;
                File out = null;
                try {
                    out = new File(getContext().getExternalFilesDir(null), "winamper-update.apk");
                    c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(30000);
                    c.setRequestProperty("User-Agent", "winamper-player");
                    c.setInstanceFollowRedirects(true);
                    int code = c.getResponseCode();
                    if (code != 200) throw new Exception("HTTP " + code);
                    long total = c.getContentLength();
                    InputStream in = new BufferedInputStream(c.getInputStream());
                    FileOutputStream fo = new FileOutputStream(out);
                    byte[] buf = new byte[16384];
                    long done = 0;
                    int lastPct = -1;
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        fo.write(buf, 0, n);
                        done += n;
                        if (total > 0) {
                            int pct = (int) (done * 100 / total);
                            if (pct != lastPct && (pct % 5 == 0 || pct == 100)) {
                                lastPct = pct;
                                JSObject e = new JSObject();
                                e.put("percent", pct);
                                notifyListeners("progress", e);
                            }
                        }
                    }
                    fo.flush(); fo.close(); in.close();
                    install(out);
                    JSObject e = new JSObject();
                    notifyListeners("done", e);
                } catch (Exception ex) {
                    if (out != null) try { out.delete(); } catch (Throwable ignored) {}
                    JSObject e = new JSObject();
                    e.put("message", ex.getMessage() == null ? "下载失败" : ex.getMessage());
                    notifyListeners("error", e);
                } finally {
                    if (c != null) try { c.disconnect(); } catch (Throwable ignored) {}
                }
            }
        }).start();
    }

    private void install(File apk) {
        Uri uri = FileProvider.getUriForFile(getContext(),
                getContext().getPackageName() + ".fileprovider", apk);
        Intent it = new Intent(Intent.ACTION_VIEW);
        it.setDataAndType(uri, "application/vnd.android.package-archive");
        it.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(it); } catch (Throwable ignored) {}
    }

    /** 极简 JSON 字符串取值（只用于 Gitee Release API 响应，够用且不引依赖）。 */
    private static String jsonStr(String body, String key) {
        int k = body.indexOf("\"" + key + "\"");
        if (k < 0) return null;
        int c = body.indexOf(':', k);
        if (c < 0) return null;
        int q = body.indexOf('"', c);
        if (q < 0) return null;
        StringBuilder sb = new StringBuilder();
        for (int i = q + 1; i < body.length(); i++) {
            char ch = body.charAt(i);
            if (ch == '\\' && i + 1 < body.length()) {
                char nx = body.charAt(++i);
                if (nx == 'n') sb.append('\n');
                else if (nx == 'r') { /* skip */ }
                else sb.append(nx);
            } else if (ch == '"') break;
            else sb.append(ch);
        }
        return sb.toString();
    }
}
