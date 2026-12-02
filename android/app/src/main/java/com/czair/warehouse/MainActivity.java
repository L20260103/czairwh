package com.czair.warehouse;

import android.content.pm.ApplicationInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private final android.os.Handler routeHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private String pendingRoute = "";
    private int routeAttempt = 0;
    private boolean routeRetryPosted = false;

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
