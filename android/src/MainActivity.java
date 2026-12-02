package ru.practice1c.trainer;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST;
    static final String SOURCE = "source.pdf";
    private static final String ENTRY = ORIGIN + "/index.html";
    private static final Map<String, String> WEB_ASSETS = makeAssets();
    private WebView web;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(0xfff5f4ee);
        harden(web);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String file = fileName(uri);
                String mime = WEB_ASSETS.get(file);
                if (mime != null && "GET".equals(request.getMethod())) {
                    try {
                        return new WebResourceResponse(mime, mime.startsWith("image/") ? null : "UTF-8", 200, "OK",
                            Collections.singletonMap("Content-Security-Policy",
                                "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'"),
                            BundledContent.open(file));
                    } catch (IOException exception) { Log.e("Practice1C", "Missing packaged resource: " + file, exception); }
                }
                return missing();
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return true;
                Uri uri = request.getUrl();
                if (SOURCE.equals(fileName(uri))) {
                    int page = 1;
                    String fragment = uri.getFragment();
                    if (fragment != null && fragment.startsWith("page=")) {
                        try { page = Integer.parseInt(fragment.substring(5)); }
                        catch (NumberFormatException ignored) { }
                    }
                    startActivity(new Intent(MainActivity.this, OriginalActivity.class).putExtra("page", page));
                    return true;
                }
                if (isLocal(uri)) return !"index.html".equals(fileName(uri));
                if ("https".equals(uri.getScheme()) && request.hasGesture()) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (ActivityNotFoundException exception) {
                        Toast.makeText(MainActivity.this, "На устройстве нет браузера.", Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }
        });
        setContentView(web);
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(ENTRY);
    }

    @Override protected void onSaveInstanceState(Bundle outState) {
        web.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    static void harden(WebView target) {
        WebSettings settings = target.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
    }

    static boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && uri.getPort() == -1;
    }

    static String fileName(Uri uri) {
        String path = uri.getPath();
        return isLocal(uri) && path != null && path.startsWith("/") ? path.substring(1) : "";
    }

    static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private static Map<String, String> makeAssets() {
        Map<String, String> assets = new HashMap<>();
        assets.put("index.html", "text/html");
        assets.put("style.css", "text/css");
        assets.put("app.mjs", "text/javascript");
        assets.put("engine.mjs", "text/javascript");
        assets.put("editor.mjs", "text/javascript");
        assets.put("view.mjs", "text/javascript");
        assets.put("screens.mjs", "text/javascript");
        assets.put("bank.json", "application/json");
        assets.put("hero.webp", "image/webp");
        assets.put("practice.ico", "image/x-icon");
        return Collections.unmodifiableMap(assets);
    }
}
