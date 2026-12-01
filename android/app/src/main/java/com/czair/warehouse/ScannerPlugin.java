package com.czair.warehouse;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Listens for the Blovedream / LECOM N60B scan engine and the other engines that unit may ship.
 * Output mode on the device must be Broadcast / Intent, not keyboard.
 */
@CapacitorPlugin(name = "Scanner")
public class ScannerPlugin extends Plugin {
    static final String N60B_RESULT = "android.intent.ACTION_DECODE_DATA";
    static final String N60B_EXTRA = "barcode_string";
    static final String N60B_TRIGGER = "android.intent.action.SCANNER_BUTTON_DOWN";

    private static final String[] RESULT_ACTIONS = {
        N60B_RESULT,
        "com.android.server.scannerservice.broadcast",
        "nlscan.action.SCANNER_RESULT",
        "android.intent.action.SCANRESULT",
        "com.android.scanner.broadcast",
        "com.seuic.scanner.action.SCANNER_RESULT",
        "com.symbol.datawedge.api.RESULT_ACTION",
        "com.honeywell.sample.action.BARCODE",
        "com.datalogic.decodewedge.decode_action"
    };

    private static final String[] EXTRA_KEYS = {
        N60B_EXTRA,
        "scannerdata",
        "SCAN_BARCODE1",
        "value",
        "scandata",
        "data",
        "barcode",
        "com.symbol.datawedge.data_string"
    };

    private final Handler handler = new Handler(Looper.getMainLooper());
    private BroadcastReceiver receiver;
    private String customAction = N60B_RESULT;
    private String customExtra = N60B_EXTRA;
    private String triggerAction = N60B_TRIGGER;
    private PluginCall pending;
    private Runnable timeout;
    private boolean heardBroadcast;

    @Override
    public void load() {
        registerReceivers();
    }

    @PluginMethod
    public void configure(PluginCall call) {
        String action = call.getString("action");
        String extra = call.getString("extra");
        String trigger = call.getString("trigger");
        if (action != null && !action.isBlank()) customAction = action.trim();
        if (extra != null && !extra.isBlank()) customExtra = extra.trim();
        if (trigger != null && !trigger.isBlank()) triggerAction = trigger.trim();
        registerReceivers();
        JSObject result = new JSObject();
        result.put("ok", true);
        call.resolve(result);
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = new JSObject();
        result.put("platform", "android");
        result.put("detected", heardBroadcast || scannerPackageInstalled());
        result.put("mode", heardBroadcast ? "broadcast" : (scannerPackageInstalled() ? "engine" : "camera"));
        result.put("action", customAction);
        result.put("extra", customExtra);
        result.put("trigger", triggerAction);
        call.resolve(result);
    }

    @PluginMethod
    public void start(PluginCall call) {
        int timeoutMs = call.getInt("timeoutMs", 8000);
        stopPending("replaced");
        pending = call;
        fireTriggers(Math.max(1, timeoutMs / 1000));
        timeout = () -> {
            if (pending == call) {
                stopTriggers();
                pending = null;
                call.reject("timeout");
            }
        };
        handler.postDelayed(timeout, timeoutMs);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopPending("cancelled");
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        unregisterReceivers();
        stopPending("destroyed");
        super.handleOnDestroy();
    }

    private void registerReceivers() {
        unregisterReceivers();
        IntentFilter filter = new IntentFilter();
        for (String action : RESULT_ACTIONS) filter.addAction(action);
        if (customAction != null && !customAction.isEmpty()) filter.addAction(customAction);
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String code = readCode(intent);
                if (code.isEmpty()) return;
                heardBroadcast = true;
                deliver(code);
            }
        };
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= 33) {
            context.registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED);
        } else {
            context.registerReceiver(receiver, filter);
        }
    }

    private void unregisterReceivers() {
        if (receiver == null) return;
        try {
            getContext().unregisterReceiver(receiver);
        } catch (IllegalArgumentException ignored) {
            // Already unregistered.
        }
        receiver = null;
    }

    private void deliver(String code) {
        stopTriggers();
        if (timeout != null) handler.removeCallbacks(timeout);
        JSObject data = new JSObject();
        data.put("code", code);
        notifyListeners("scan", data);
        if (pending != null) {
            PluginCall call = pending;
            pending = null;
            call.resolve(data);
        }
    }

    private void stopPending(String reason) {
        if (timeout != null) handler.removeCallbacks(timeout);
        stopTriggers();
        if (pending != null) {
            pending.reject(reason);
            pending = null;
        }
    }

    private void fireTriggers(int seconds) {
        Context context = getContext();
        send(context, triggerAction, null, null);
        send(context, "com.android.scanner.service_settings", "scanner_open", "1");
        Intent newland = new Intent("nlscan.action.SCANNER_TRIG");
        newland.putExtra("SCAN_TIMEOUT", Math.min(9, Math.max(1, seconds)));
        context.sendBroadcast(newland);
        send(context, "android.intent.action.SCANNER_START", null, null);
        Intent zebra = new Intent("com.symbol.datawedge.api.ACTION");
        zebra.putExtra("com.symbol.datawedge.api.SOFT_SCAN_TRIGGER", "START_SCANNING");
        context.sendBroadcast(zebra);
    }

    private void stopTriggers() {
        Context context = getContext();
        send(context, "android.intent.action.SCANNER_STOP", null, null);
        Intent zebra = new Intent("com.symbol.datawedge.api.ACTION");
        zebra.putExtra("com.symbol.datawedge.api.SOFT_SCAN_TRIGGER", "STOP_SCANNING");
        context.sendBroadcast(zebra);
    }

    private static void send(Context context, String action, String key, String value) {
        if (action == null || action.isBlank()) return;
        Intent intent = new Intent(action);
        if (key != null) intent.putExtra(key, value);
        context.sendBroadcast(intent);
    }

    static String readCode(Intent intent) {
        if (intent == null) return "";
        Bundle extras = intent.getExtras();
        if (extras == null) return "";
        String preferred = extras.getString(N60B_EXTRA);
        if (preferred != null && !preferred.trim().isEmpty()) return preferred.trim();
        for (String key : EXTRA_KEYS) {
            String value = stringExtra(extras, key);
            if (!value.isEmpty()) return value;
        }
        for (String key : extras.keySet()) {
            String value = stringExtra(extras, key);
            if (value.length() >= 3 && value.length() <= 80) return value;
        }
        return "";
    }

    private static String stringExtra(Bundle extras, String key) {
        Object value = extras.get(key);
        if (value instanceof String text) return text.trim();
        if (value instanceof byte[] bytes && bytes.length > 0) return new String(bytes).trim();
        return "";
    }

    private boolean scannerPackageInstalled() {
        String[] packages = {
            "com.android.scanner",
            "com.urovo.scanservice",
            "com.nlscan.android.scanservice",
            "com.symbol.datawedge",
            "com.honeywell.decoder",
            "com.seuic.scanner"
        };
        for (String name : packages) {
            try {
                getContext().getPackageManager().getPackageInfo(name, 0);
                return true;
            } catch (Exception ignored) {
                // Not this vendor.
            }
        }
        return false;
    }
}
