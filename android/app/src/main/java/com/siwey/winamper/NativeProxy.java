package com.siwey.winamper;

import android.net.Uri;
import android.os.Build;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * APK 原生代理层（v1.9.33）：把桌面版验证过的音源链路搬进 Android WebView。
 *
 * 通过 WebViewClient.shouldInterceptRequest 拦截同源相对路径（/proxy、/kugou/*、/qq/*），
 * 在原生侧用 HttpURLConnection 发请求并直接把输入流交给 WebView：
 *   · 彻底绕开 WebView 的 CORS 与混合内容限制，不需要额外开端口或改权限；
 *   · /proxy 透传 Range / HEAD，音频可边下边播、拖动进度；
 *   · 搜索与取链逻辑与桌面版 Tauri 端保持一致（QQ 官方搜索 + mid 真 FLAC + 酷狗原唱）。
 */
public final class NativeProxy {

    private static final String UA = "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36";
    private static final String KUGOU_SEARCH = "http://mobilecdn.kugou.com/api/v3/search/song";
    private static final String KUGOU_CDN = "https://trackercdn.kugou.com/i/v2/";
    private static final String QQ_SEARCH = "https://u.y.qq.com/cgi-bin/musicu.fcg";
    private static final String QQ_DIRECT = "http://music.xn--q35am7h.site/";
    private static final String QQ_SOURCE = "QQ音乐";

    private NativeProxy() {}

    /** 返回 null 表示不拦截，交回 Capacitor 本地服务器处理。 */
    public static WebResourceResponse handle(WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (uri == null) return null;
        String path = uri.getPath();
        if (path == null) return null;
        switch (path) {
            case "/proxy":        return handleProxy(request, uri);
            case "/kugou/search": return jsonResp(kugouSearch(uri.getQueryParameter("keyword"), intParam(uri, 30)));
            case "/kugou/url":    return jsonResp(kugouUrl(uri.getQueryParameter("hash")));
            case "/qq/search":    return jsonResp(qqSearch(uri.getQueryParameter("keyword"), intParam(uri, 30)));
            case "/qq/url":       return jsonResp(qqUrl(uri.getQueryParameter("mid")));
            default:              return null;
        }
    }

    private static int intParam(Uri uri, int def) {
        String v = uri.getQueryParameter("limit");
        if (v == null) return def;
        try { int n = Integer.parseInt(v); return n > 0 && n <= 60 ? n : def; }
        catch (Throwable t) { return def; }
    }

    private static WebResourceResponse jsonResp(String json) {
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "*");
        h.put("Cache-Control", "no-store");
        WebResourceResponse w = new WebResourceResponse("application/json", "utf-8",
                new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8)));
        w.setResponseHeaders(h);
        return w;
    }

    private static WebResourceResponse errResp(String msg, int code) {
        try {
            return jsonResp("{\"error\":\"" + msg + "\"}", code);
        } catch (Throwable t) {
            return jsonResp("{\"error\":\"unknown\"}", 500);
        }
    }

    private static WebResourceResponse jsonResp(String json, int status) {
        WebResourceResponse w = jsonResp(json);
        if (Build.VERSION.SDK_INT >= 21) w.setStatusCodeAndReasonPhrase(status, status == 400 ? "Bad Request" : "Bad Gateway");
        return w;
    }

    private static HttpURLConnection open(String url, String method, Map<String, String> headers,
                                          byte[] body, int connectMs, int readMs) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod(method);
        c.setConnectTimeout(connectMs);
        c.setReadTimeout(readMs);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("User-Agent", UA);
        if (headers != null) {
            for (Map.Entry<String, String> e : headers.entrySet()) {
                if (e.getValue() != null) c.setRequestProperty(e.getKey(), e.getValue());
            }
        }
        if (body != null) {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            OutputStream os = c.getOutputStream();
            try { os.write(body); } finally { os.close(); }
        }
        return c;
    }

    private static byte[] readAll(InputStream in, int max) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n, total = 0;
        while ((n = in.read(buf)) > 0) {
            total += n;
            if (total > max) throw new IllegalStateException("body too large");
            bo.write(buf, 0, n);
        }
        return bo.toByteArray();
    }

    private static String getText(String url, Map<String, String> headers, int timeoutMs) {
        HttpURLConnection c = null;
        try {
            c = open(url, "GET", headers, null, timeoutMs, timeoutMs);
            if (c.getResponseCode() != 200) return null;
            InputStream in = c.getInputStream();
            try { return new String(readAll(in, 8 * 1024 * 1024), StandardCharsets.UTF_8); }
            finally { in.close(); }
        } catch (Throwable t) {
            return null;
        } finally {
            if (c != null) try { c.disconnect(); } catch (Throwable ignored) {}
        }
    }

    private static String postText(String url, byte[] body, Map<String, String> headers, int timeoutMs) {
        HttpURLConnection c = null;
        try {
            c = open(url, "POST", headers, body, timeoutMs, timeoutMs);
            if (c.getResponseCode() != 200) return null;
            InputStream in = c.getInputStream();
            try { return new String(readAll(in, 8 * 1024 * 1024), StandardCharsets.UTF_8); }
            finally { in.close(); }
        } catch (Throwable t) {
            return null;
        } finally {
            if (c != null) try { c.disconnect(); } catch (Throwable ignored) {}
        }
    }

    /** 音频直链透明代理：透传 Range / HEAD，流式回传，带 CORS 头。 */
    private static WebResourceResponse handleProxy(WebResourceRequest req, Uri uri) {
        String target = uri.getQueryParameter("url");
        if (target == null || !(target.startsWith("http://") || target.startsWith("https://"))) {
            return errResp("invalid target", 400);
        }
        Map<String, String> h = new HashMap<>();
        Map<String, String> rh = new HashMap<>();
        rh.put("Access-Control-Allow-Origin", "*");
        String range = req.getRequestHeaders().get("Range");
        if (range != null) h.put("Range", range);
        String method = "HEAD".equalsIgnoreCase(req.getMethod()) ? "HEAD" : "GET";
        HttpURLConnection c = null;
        try {
            c = open(target, method, h, null, 12000, 30000);
            int status = c.getResponseCode();
            for (String key : new String[]{"Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "ETag"}) {
                String v = c.getHeaderField(key);
                if (v != null) rh.put(key, v);
            }
            InputStream in = null;
            if ("HEAD".equals(method)) {
                in = new ByteArrayInputStream(new byte[0]);
            } else {
                try { in = status >= 400 ? c.getErrorStream() : c.getInputStream(); }
                catch (Throwable ignored) {}
                if (in == null) in = new ByteArrayInputStream(new byte[0]);
            }
            String ct = c.getContentType();
            WebResourceResponse w = new WebResourceResponse(
                    ct != null ? ct.split(";")[0].trim() : "application/octet-stream", null, in);
            if (Build.VERSION.SDK_INT >= 21) {
                w.setStatusCodeAndReasonPhrase(status, reason(status));
            }
            w.setResponseHeaders(rh);
            return w;
        } catch (Throwable t) {
            if (c != null) try { c.disconnect(); } catch (Throwable ignored) {}
            return errResp("upstream failed", 502);
        }
    }

    private static String reason(int status) {
        if (status == 200) return "OK";
        if (status == 206) return "Partial Content";
        if (status == 404) return "Not Found";
        if (status == 416) return "Range Not Satisfiable";
        return "Response";
    }

    /* ── 酷狗：搜索 + hash 取链 ─────────────────────────────────────────── */

    private static String kugouSearch(String kw, int limit) {
        if (kw == null || kw.trim().isEmpty()) return "{\"list\":[]}";
        try {
            String url = KUGOU_SEARCH + "?format=json&keyword=" + enc(kw) + "&page=1&pagesize=" + limit + "&showtype=1";
            String text = getText(url, null, 12000);
            if (text == null) return "{\"list\":[]}";
            JSONArray rows = new JSONObject(text).optJSONObject("data").optJSONArray("info");
            JSONArray out = new JSONArray();
            if (rows == null) return "{\"list\":[]}";
            for (int i = 0; i < rows.length(); i++) {
                JSONObject it = rows.optJSONObject(i);
                if (it == null) continue;
                String h = it.optString("sqhash", "");
                long size = it.optLong("sqfilesize", 0);
                String ext = "flac";
                boolean paid = isPaid(it, "pay_type_sq", "price_sq");
                if (h.isEmpty()) {
                    h = it.optString("320hash", "");
                    size = it.optLong("320filesize", 0);
                    ext = "mp3";
                    paid = isPaid(it, "pay_type_320", "price_320");
                }
                if (h.isEmpty()) {
                    h = it.optString("hash", "");
                    size = it.optLong("filesize", 0);
                    ext = "mp3";
                    paid = isPaid(it, "pay_type", "price");
                }
                if (h.isEmpty()) continue;
                JSONObject o = new JSONObject();
                o.put("name", it.optString("songname", ""));
                o.put("art", it.optString("singername", ""));
                o.put("album", it.optString("album_name", ""));
                o.put("hash", h);
                o.put("duration", it.optLong("duration", 0));
                o.put("size", size);
                o.put("ext", ext);
                o.put("paid", paid);
                out.put(o);
            }
            sortSongs(out);
            return "{\"list\":" + trim(out, limit).toString() + "}";
        } catch (Throwable t) {
            return "{\"list\":[]}";
        }
    }

    private static boolean isPaid(JSONObject it, String key1, String key2) {
        try {
            return !it.isNull(key1) && it.getLong(key1) != 0
                    || !it.isNull(key2) && it.getLong(key2) != 0;
        } catch (Throwable t) { return false; }
    }

    private static String kugouUrl(String hash) {
        if (hash == null || hash.isEmpty()) return "{\"url\":\"\",\"reason\":\"empty-hash\"}";
        try {
            String key = md5(hash + "kgcloudv2");
            String url = KUGOU_CDN + "?cdnBackup=1&behavior=download&pid=1&cmd=21&appid=1001&hash="
                    + enc(hash) + "&key=" + key;
            String text = getText(url, null, 12000);
            JSONObject d = new JSONObject(text);
            if (d.optLong("status", -1) != 1) return "{\"url\":\"\",\"reason\":\"paid-or-denied\"}";
            JSONArray arr = d.optJSONArray("mp3Url");
            String u = "";
            if (arr != null) for (int i = 0; i < arr.length(); i++) {
                String s = arr.optString(i, "");
                if (!s.isEmpty()) { u = s; break; }
            }
            if (u.isEmpty()) return "{\"url\":\"\",\"reason\":\"no-url\"}";
            JSONObject r = new JSONObject();
            r.put("url", u);
            r.put("size", d.optLong("fileSize", 0));
            r.put("ext", "");
            return r.toString();
        } catch (Throwable t) {
            return "{\"url\":\"\",\"reason\":\"request-failed\"}";
        }
    }

    /* ── QQ 音乐：官方搜索 + mid 聚合真 FLAC ─────────────────────────────── */

    private static String qqSearch(String kw, int limit) {
        if (kw == null || kw.trim().isEmpty()) return "{\"list\":[]}";
        String rowsJson = null;
        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                String q36 = String.format("%032x", System.nanoTime() ^ (System.currentTimeMillis() << 13));
                String uid = String.valueOf(1000000000L + Math.abs(System.nanoTime() % 8999999999L));
                JSONObject body = new JSONObject();
                JSONObject comm = new JSONObject();
                comm.put("ct", 11).put("cv", "13020508").put("v", "13020508")
                        .put("QIMEI36", q36).put("tmeAppID", "qqmusic").put("format", "json")
                        .put("inCharset", "-utf-8").put("outCharset", "-utf-8").put("uid", uid);
                JSONObject param = new JSONObject();
                param.put("searchid", uid).put("query", kw).put("search_type", 0)
                        .put("num_per_page", limit).put("page_num", 1).put("highlight", 1).put("grp", 1);
                JSONObject req = new JSONObject();
                req.put("module", "music.search.SearchCgiService")
                        .put("method", "DoSearchForQQMusicMobile").put("param", param);
                body.put("comm", comm).put("music.search.SearchCgiService.DoSearchForQQMusicMobile", req);
                Map<String, String> h = new HashMap<>();
                h.put("Referer", "https://y.qq.com/");
                h.put("Origin", "https://y.qq.com");
                String text = postText(QQ_SEARCH, body.toString().getBytes(StandardCharsets.UTF_8), h, 12000);
                if (text == null) continue;
                JSONObject root = new JSONObject(text);
                JSONObject data = root.optJSONObject("music.search.SearchCgiService.DoSearchForQQMusicMobile").optJSONObject("data");
                if (data == null || data.optLong("code", -1) != 0) continue;
                JSONArray arr = data.optJSONObject("body").optJSONArray("item_song");
                if (arr != null && arr.length() > 0) { rowsJson = arr.toString(); break; }
            } catch (Throwable ignored) {}
        }
        if (rowsJson == null) return qqSearchSmartbox(kw, limit);
        try {
            JSONArray rows = new JSONArray(rowsJson);
            JSONArray out = new JSONArray();
            for (int i = 0; i < rows.length(); i++) {
                JSONObject it = rows.optJSONObject(i);
                if (it == null) continue;
                String mid = it.optString("mid", "");
                if (mid.isEmpty()) continue;
                JSONObject f = it.optJSONObject("file");
                long size = 0;
                String ext = "mp3";
                String[][] quality = {{"size_flac", "flac"}, {"size_ape", "ape"},
                        {"size_320mp3", "mp3"}, {"size_128mp3", "mp3"}};
                for (String[] q : quality) {
                    long s = f == null ? 0 : f.optLong(q[0], 0);
                    if (s > 0) { size = s; ext = q[1]; break; }
                }
                StringBuilder art = new StringBuilder();
                JSONArray singers = it.optJSONArray("singer");
                if (singers != null) for (int j = 0; j < singers.length(); j++) {
                    String n = singers.optJSONObject(j).optString("name", "");
                    if (!n.isEmpty()) {
                        if (art.length() > 0) art.append("/");
                        art.append(n);
                    }
                }
                JSONObject o = new JSONObject();
                o.put("name", it.optString("name", ""));
                o.put("art", art.toString());
                JSONObject album = it.optJSONObject("album");
                JSONObject pay = it.optJSONObject("pay");
                o.put("album", album != null ? album.optString("name", "") : "");
                o.put("mid", mid);
                o.put("duration", it.optLong("interval", 0));
                o.put("size", size);
                o.put("ext", ext);
                o.put("paid", pay != null && pay.optLong("pay_down", 0) != 0);
                out.put(o);
            }
            sortSongs(out);
            return "{\"list\":" + trim(out, limit).toString() + "}";
        } catch (Throwable t) {
            return "{\"list\":[]}";
        }
    }

    /* QQ 主搜索偶发风控（code 0 但列表空）时改用联想接口：原唱通常排第一位 */
    private static String qqSearchSmartbox(String kw, int limit) {
        try {
            String url = "https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?key=" + enc(kw)
                    + "&format=json&inCharset=utf-8&outCharset=utf-8";
            String text = getText(url, null, 12000);
            if (text == null) return "{\"list\":[]}";
            JSONObject root = new JSONObject(text);
            JSONObject data = root.optJSONObject("data");
            JSONObject song = data == null ? null : data.optJSONObject("song");
            JSONArray rows = song == null ? null : song.optJSONArray("itemlist");
            JSONArray out = new JSONArray();
            if (rows == null) return "{\"list\":[]}";
            for (int i = 0; i < rows.length() && out.length() < limit; i++) {
                JSONObject it = rows.optJSONObject(i);
                if (it == null) continue;
                String mid = it.optString("mid", "");
                if (mid.isEmpty()) continue;
                JSONObject o = new JSONObject();
                o.put("name", it.optString("name", ""));
                o.put("art", it.optString("singer", ""));
                o.put("album", "");
                o.put("mid", mid);
                o.put("duration", 0);
                o.put("size", 0);
                o.put("ext", "mp3");
                o.put("paid", false);
                out.put(o);
            }
            return "{\"list\":" + out.toString() + "}";
        } catch (Throwable t) {
            return "{\"list\":[]}";
        }
    }

    private static String qqUrl(String mid) {
        if (mid == null || mid.isEmpty()) return "{\"url\":\"\",\"reason\":\"empty-mid\"}";
        for (int attempt = 0; attempt < 3; attempt++) {
            String url = QQ_DIRECT + "?api=get_song_with_source&id=" + enc(mid) + "&source=" + enc(QQ_SOURCE);
            Map<String, String> h = new HashMap<>();
            h.put("Connection", "close");
            String text = getText(url, h, 6000);
            if (text != null) {
                try {
                    JSONArray d = new JSONObject(text).optJSONArray("data");
                    JSONObject chosen = null;
                    if (d != null) {
                        for (int i = 0; i < d.length(); i++) {
                            JSONObject x = d.optJSONObject(i);
                            String u = x.optString("url", "");
                            if (u.toLowerCase(Locale.ROOT).split("\\?")[0].endsWith(".flac")) { chosen = x; break; }
                        }
                        if (chosen == null && d.length() > 0) chosen = d.optJSONObject(0);
                    }
                    if (chosen != null) {
                        String u = chosen.optString("url", "");
                        if (!u.isEmpty()) {
                            JSONObject r = new JSONObject();
                            r.put("url", u).put("size", chosen.optLong("size", 0))
                                    .put("ext", chosen.optString("type", "flac")).put("exact", true);
                            return r.toString();
                        }
                    }
                    return "{\"url\":\"\",\"reason\":\"empty-data\"}";
                } catch (Throwable ignored) {}
            }
        }
        return "{\"url\":\"\",\"reason\":\"upstream-failed\"}";
    }

    /* ── 排序：单人原唱优先，Live/翻唱/合唱/伴奏降权 ──────────────────────── */

    private static void sortSongs(JSONArray arr) throws Exception {
        List<JSONObject> list = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) list.add(arr.optJSONObject(i));
        Collections.sort(list, new Comparator<JSONObject>() {
            @Override public int compare(JSONObject a, JSONObject b) {
                return Integer.compare(score(a), score(b));
            }
        });
        for (int i = 0; i < list.size(); i++) arr.put(i, list.get(i));
    }

    private static int score(JSONObject x) {
        String art = x.optString("art", "");
        String name = x.optString("name", "");
        boolean solo = !art.isEmpty() && !art.contains("/") && !art.toLowerCase(Locale.ROOT).contains(" feat");
        boolean bad = false;
        for (String k : new String[]{"Live", "live", "翻唱", "伴奏", "Cover", "cover", "DJ", "版", "Remix"}) {
            if (name.contains(k)) { bad = true; break; }
        }
        return (solo && !bad) ? 0 : 1;
    }

    private static JSONArray trim(JSONArray arr, int limit) throws Exception {
        JSONArray out = new JSONArray();
        for (int i = 0; i < Math.min(arr.length(), limit); i++) out.put(arr.opt(i));
        return out;
    }

    private static String enc(String s) {
        try { return URLEncoder.encode(s == null ? "" : s, "UTF-8"); }
        catch (Throwable t) { return s == null ? "" : s; }
    }

    private static String md5(String s) throws Exception {
        byte[] b = MessageDigest.getInstance("MD5").digest(s.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        for (byte v : b) sb.append(String.format("%02x", v & 0xff));
        return sb.toString();
    }
}
