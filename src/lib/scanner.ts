import { Capacitor, registerPlugin } from "@capacitor/core";

import { loadScannerSettings, type ScannerSettings } from "@/lib/scannerProfiles";

export type ScannerStatus = {
  platform: string;
  detected: boolean;
  mode: "broadcast" | "engine" | "camera" | "wedge";
  action: string;
  extra: string;
  trigger: string;
};

type ScannerPlugin = {
  configure(options: ScannerSettings): Promise<{ ok: boolean }>;
  status(): Promise<ScannerStatus>;
  start(options: { timeoutMs: number }): Promise<{ code: string }>;
  stop(): Promise<void>;
  addListener(event: "scan", handler: (event: { code: string }) => void): Promise<{ remove: () => Promise<void> }>;
};

const native = Capacitor.isNativePlatform() ? registerPlugin<ScannerPlugin>("Scanner") : null;

export function scannerIsNative(): boolean {
  return native !== null;
}

export async function configureNativeScanner(settings: ScannerSettings = loadScannerSettings()) {
  if (!native) return;
  await native.configure(settings);
}

export async function nativeScannerStatus(): Promise<ScannerStatus | null> {
  if (!native) return null;
  return native.status();
}

export async function startNativeScan(timeoutMs: number): Promise<string> {
  if (!native) throw new Error("no-native-scanner");
  const result = await native.start({ timeoutMs });
  return result.code;
}

export async function stopNativeScan() {
  if (!native) return;
  await native.stop();
}

export async function listenForHardwareScan(onCode: (code: string) => void): Promise<() => void> {
  if (!native) return () => {};
  const handle = await native.addListener("scan", (event) => {
    if (event.code) onCode(event.code);
  });
  return () => {
    void handle.remove();
  };
}

export function cameraScanSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}
