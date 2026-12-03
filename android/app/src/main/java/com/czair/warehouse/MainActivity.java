package com.czair.warehouse;

import android.content.pm.ApplicationInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private final android.os.Handler routeHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private String pendingRoute = "";
    private int routeAttempt = 0;
    private boolean routeRetryPosted = false;
    private boolean freshLiveRequested = false;
    private int bustAttempts = 0;
    private int shellReports = 0;
    private static final String LIVE_ORIGIN = "https://l20260103.github.io/czairwh/";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            android.webkit.WebView.setWebContentsDebuggingEnabled(true);
        }
        setTheme(R.style.AppTheme_NoActionBar);
        supportRequestWindowFeature(Window.FEATURE_NO_TITLE);
        registerPlugin(ScannerPlugin.class);
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
        if (getSupportActionBar() != null) getSupportActionBar().hide();
        paintOpaqueBackground();
        applySystemBars();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyDebugRoute(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        applyDebugRoute(getIntent());
        applySystemBars();
        paintOpaqueBackground();
        if (getBridge() != null && getBridge().getWebView() != null) {
            android.webkit.WebView webView = getBridge().getWebView();
            webView.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
            if (openOfflineFallback(webView) || openPackedCopy(webView)) {
                reportShell();
            } else {
                bustLiveDocument(webView);
                reportShell();
            }
            webView.setFocusable(true);
            webView.setFocusableInTouchMode(true);
            webView.requestFocus();
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setBackgroundColor(pageColor());
            if (isEmulator()) {
                webView.setLayerType(View.LAYER_TYPE_SOFTWARE, null);
            }
        }
    }

    /** The launch theme must not leave a tiled bitmap under a transparent WebView. */
    private void paintOpaqueBackground() {
        int color = pageColor();
        getWindow().getDecorView().setBackgroundColor(color);
        View content = findViewById(android.R.id.content);
        if (content != null) content.setBackgroundColor(color);
    }

    private int pageColor() {
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        return night ? Color.parseColor("#0B0C0E") : Color.parseColor("#F6F6F8");
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applySystemBars();
    }

    /** Transparent system bars. Icon colour follows the device theme so light and dark both stay readable. */
    private void applySystemBars() {
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller == null) return;
        controller.setAppearanceLightStatusBars(!night);
        controller.setAppearanceLightNavigationBars(!night);
    }

    /** A failed live load uses the packed copy. The smoke test requests that path directly. */
    private boolean openOfflineFallback(WebView webView) {
        Intent intent = getIntent();
        if (intent == null || !"1".equals(intent.getStringExtra("cz_offline"))) return false;
        if (freshLiveRequested) return true;
        freshLiveRequested = true;
        webView.loadUrl(LIVE_ORIGIN + "no-such-page-cz-offline");
        return true;
    }

    /** A smoke launch can ask for the copy packed in this APK, so the pull request is what gets driven. */
    private boolean openPackedCopy(WebView webView) {
        Intent intent = getIntent();
        if (intent == null || !"1".equals(intent.getStringExtra("cz_bundle"))) return false;
        if (freshLiveRequested) return true;
        if (getBridge() == null || getBridge().getErrorUrl() == null) return false;
        freshLiveRequested = true;
        String route = intent.getStringExtra("cz_route");
        String hash = route != null && route.startsWith("#") ? route : "";
        webView.loadUrl(getBridge().getErrorUrl() + hash);
        return true;
    }

    /** Each cold start asks Pages for a fresh document. A route launch keeps its hash. */
    private void bustLiveDocument(WebView webView) {
        if (freshLiveRequested) return;
        Intent intent = getIntent();
        if (intent != null && intent.getStringExtra("cz_route") != null) return;
        String url = webView.getUrl();
        if (url == null || !url.startsWith(LIVE_ORIGIN)) {
            if (bustAttempts < 8) {
                bustAttempts += 1;
                routeHandler.postDelayed(() -> bustLiveDocument(webView), 400);
            }
            return;
        }
        if (url.contains("cz=")) {
            freshLiveRequested = true;
            return;
        }
        freshLiveRequested = true;
        String hash = "";
        int hashAt = url.indexOf('#');
        if (hashAt >= 0) hash = url.substring(hashAt);
        webView.loadUrl(LIVE_ORIGIN + "?cz=" + System.currentTimeMillis() + hash);
    }

    /** live means the WebView is showing GitHub Pages. bundle means the copy packed in the APK. */
    private void reportShell() {
        if (getBridge() == null || getBridge().getWebView() == null) {
            scheduleShell();
            return;
        }
        getBridge().getWebView().evaluateJavascript(
            "(function(){try{var html=document.documentElement?document.documentElement.innerHTML:'';if(!html||html.length<40)return '';var bundled=html.indexOf('cz-bundle-only')>=0;return (bundled?'bundle':'live')+' '+location.href;}catch(e){return '';}})()",
            value -> {
                String raw = value == null ? "" : value.replace("\"", "");
                if (raw.isEmpty() || "null".equals(raw)) {
                    scheduleShell();
                    return;
                }
                android.util.Log.i("CZApp", "CZ_SHELL " + raw);
                scheduleShell();
            }
        );
    }

    private void scheduleShell() {
        if (shellReports > 40) return;
        shellReports += 1;
        routeHandler.postDelayed(this::reportShell, 500);
    }

    /** Hardware WebView layers screenshot as black on the emulator GPU. Real devices stay accelerated. */
    private void applyDebugRoute(Intent intent) {
        if (intent == null || (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) == 0) return;
        String route = intent.getStringExtra("cz_route");
        if (route == null || route.isEmpty()) return;
        if (!route.equals(pendingRoute)) {
            pendingRoute = route;
            routeAttempt = 0;
        }
        if (getBridge() == null || getBridge().getWebView() == null) {
            scheduleDebugRoute(intent);
            return;
        }
        String quoted = org.json.JSONObject.quote(route);
        getBridge().getWebView().evaluateJavascript(
            "(function(){var root=document.getElementById('root');if(!root||!root.firstElementChild)return 'wait';if(location.hash!==" + quoted + "){location.hash=" + quoted + ";}setTimeout(function(){window.scrollTo(0,0);document.querySelectorAll('[data-scroll-root]').forEach(function(node){node.scrollTop=0;});window.__czReportScroll&&window.__czReportScroll();},400);return location.hash;})()",
            value -> {
                String raw = value == null ? "" : value.replace("\"", "");
                if (route.equals(raw)) {
                    intent.removeExtra("cz_route");
                    pendingRoute = "";
                    routeAttempt = 0;
                    return;
                }
                scheduleDebugRoute(intent);
            }
        );
    }

    private void scheduleDebugRoute(Intent intent) {
        if (routeRetryPosted || routeAttempt > 25) return;
        routeAttempt += 1;
        routeRetryPosted = true;
        routeHandler.postDelayed(() -> {
            routeRetryPosted = false;
            applyDebugRoute(intent);
        }, 400);
    }

    private boolean isEmulator() {
        String fingerprint = Build.FINGERPRINT == null ? "" : Build.FINGERPRINT;
        String model = Build.MODEL == null ? "" : Build.MODEL;
        String hardware = Build.HARDWARE == null ? "" : Build.HARDWARE;
        return fingerprint.contains("generic")
            || fingerprint.contains("emulator")
            || model.contains("Emulator")
            || model.contains("Android SDK built for")
            || hardware.contains("goldfish")
            || hardware.contains("ranchu");
    }
}
