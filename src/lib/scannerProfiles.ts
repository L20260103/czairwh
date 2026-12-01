/** Blovedream / LECOM N60B defaults, plus the other engines that unit may ship with. */

export type ScannerProfile = {
  id: string;
  action: string;
  extra: string;
  trigger?: string;
};

export const N60B_RESULT_ACTION = "android.intent.ACTION_DECODE_DATA";
export const N60B_RESULT_EXTRA = "barcode_string";
export const N60B_TRIGGER_ACTION = "android.intent.action.SCANNER_BUTTON_DOWN";

export const SCANNER_PROFILES: ScannerProfile[] = [
  { id: "blovedream", action: N60B_RESULT_ACTION, extra: N60B_RESULT_EXTRA, trigger: N60B_TRIGGER_ACTION },
  { id: "scan-service", action: "com.android.server.scannerservice.broadcast", extra: "scannerdata", trigger: "com.android.scanner.service_settings" },
  { id: "newland", action: "nlscan.action.SCANNER_RESULT", extra: "SCAN_BARCODE1", trigger: "nlscan.action.SCANNER_TRIG" },
  { id: "idata", action: "android.intent.action.SCANRESULT", extra: "value", trigger: "android.intent.action.SCANNER_START" },
  { id: "seuic", action: "com.android.scanner.broadcast", extra: "scandata" },
  { id: "zebra", action: "com.symbol.datawedge.api.RESULT_ACTION", extra: "com.symbol.datawedge.data_string", trigger: "com.symbol.datawedge.api.ACTION" },
  { id: "honeywell", action: "com.honeywell.sample.action.BARCODE", extra: "data" },
];

export const KNOWN_BARCODE_KEYS = [
  N60B_RESULT_EXTRA,
  "scannerdata",
  "SCAN_BARCODE1",
  "value",
  "scandata",
  "data",
  "barcode",
  "com.symbol.datawedge.data_string",
];

export function readBarcode(extras: Record<string, string | undefined>, preferred?: string): string {
  const keys = preferred ? [preferred, ...KNOWN_BARCODE_KEYS] : KNOWN_BARCODE_KEYS;
  for (const key of keys) {
    const value = extras[key]?.trim();
    if (value) return value;
  }
  for (const value of Object.values(extras)) {
    const text = value?.trim();
    if (text && text.length >= 3 && text.length <= 80) return text;
  }
  return "";
}

export type ScannerSettings = {
  action: string;
  extra: string;
  trigger: string;
  timeoutMs: number;
};

export const DEFAULT_SCANNER_SETTINGS: ScannerSettings = {
  action: N60B_RESULT_ACTION,
  extra: N60B_RESULT_EXTRA,
  trigger: N60B_TRIGGER_ACTION,
  timeoutMs: 8000,
};

const STORAGE_KEY = "cz-scanner-settings";

export function loadScannerSettings(): ScannerSettings {
  if (typeof localStorage === "undefined") return DEFAULT_SCANNER_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SCANNER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ScannerSettings>;
    return {
      action: parsed.action?.trim() || DEFAULT_SCANNER_SETTINGS.action,
      extra: parsed.extra?.trim() || DEFAULT_SCANNER_SETTINGS.extra,
      trigger: parsed.trigger?.trim() || DEFAULT_SCANNER_SETTINGS.trigger,
      timeoutMs: Number.isFinite(parsed.timeoutMs) ? Math.min(20000, Math.max(1000, Number(parsed.timeoutMs))) : 8000,
    };
  } catch {
    return DEFAULT_SCANNER_SETTINGS;
  }
}

export function saveScannerSettings(settings: ScannerSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
