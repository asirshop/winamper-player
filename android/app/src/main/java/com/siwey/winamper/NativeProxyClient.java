package com.siwey.winamper;

import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;

/**
 * 继承 Capacitor 的 BridgeWebViewClient，仅拦截原生代理路径，
 * 其余导航、本地资源加载、文件选择等完全沿用 Capacitor 原行为。
 */
public final class NativeProxyClient extends BridgeWebViewClient {
    public NativeProxyClient(Bridge bridge) {
        super(bridge);
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        WebResourceResponse r = NativeProxy.handle(request);
        return r != null ? r : super.shouldInterceptRequest(view, request);
    }
}
