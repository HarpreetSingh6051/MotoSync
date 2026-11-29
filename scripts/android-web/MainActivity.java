package com.motosync.app;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.net.Uri;
import java.io.*;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final String ORIGIN = "https://motosync-rider.vercel.app";
    private WebView web;
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(0xff101817);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !trusted(request.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!trusted(uri) || !"GET".equals(request.getMethod())) return null;
                String path = uri.getPath();
                if (path == null || path.startsWith("/api/") || path.contains("..")) return null;
                String file = path.equals("/") ? "index.html" : path.substring(1);
                if (!file.contains(".")) file += ".html";
                try {
                    InputStream stream = getAssets().open("site/" + file);
                    return new WebResourceResponse(mime(file), null, stream);
                } catch (IOException e) { return null; }
            }
        });
        setContentView(web);
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(ORIGIN + "/");
    }
    private static boolean trusted(Uri uri) {
        return "https".equals(uri.getScheme()) && "motosync-rider.vercel.app".equals(uri.getHost()) && uri.getPort() == -1;
    }
    private static String mime(String path) {
        String ext = path.substring(path.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
        if (ext.equals("js")) return "application/javascript";
        if (ext.equals("ttf")) return "font/ttf";
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        return type == null ? "application/octet-stream" : type;
    }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override public void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state); web.saveState(state); }
}

