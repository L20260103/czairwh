import { useEffect, useState } from "react";

import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_SCANNER_SETTINGS,
  loadScannerSettings,
  saveScannerSettings,
  type ScannerSettings,
} from "@/lib/scannerProfiles";
import { configureNativeScanner, nativeScannerStatus, scannerIsNative, startNativeScan, type ScannerStatus } from "@/lib/scanner";

/** N60B scan engine settings. Broadcast output is required for the scan button. */
export function ScannerPage() {
  const [settings, setSettings] = useState<ScannerSettings>(() => loadScannerSettings());
  const [status, setStatus] = useState<ScannerStatus | null>(null);
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void nativeScannerStatus().then(setStatus);
  }, []);

  function update(patch: Partial<ScannerSettings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveScannerSettings(next);
    void configureNativeScanner(next);
  }

  async function testScan() {
    setBusy(true);
    setResult("");
    try {
      const code = await startNativeScan(settings.timeoutMs);
      setResult(code || "No code");
    } catch (error) {
      setResult(error instanceof Error && error.message === "timeout" ? "No scan before the timeout." : "Scanner did not start.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid max-w-xl gap-4" data-testid="scanner-settings">
      <PageHeader title="Scanner" />
      <section className="rounded-2xl bg-white p-4 shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)]">
        <p className="text-sm font-semibold text-[#1c3144]">{scannerIsNative() ? "Android app" : "Browser"}</p>
        <p className="mt-1 text-sm text-[#52616c]" data-testid="scanner-mode">
          {status ? `${status.mode}${status.detected ? " · engine found" : ""}` : "Keyboard wedge"}
        </p>
      </section>
      <label className="grid gap-1 text-sm font-medium text-[#1c3144]">
        Result action
        <Input value={settings.action} onChange={(event) => update({ action: event.target.value })} className="h-11" />
      </label>
      <label className="grid gap-1 text-sm font-medium text-[#1c3144]">
        Result extra
        <Input value={settings.extra} onChange={(event) => update({ extra: event.target.value })} className="h-11" />
      </label>
      <label className="grid gap-1 text-sm font-medium text-[#1c3144]">
        Trigger action
        <Input value={settings.trigger} onChange={(event) => update({ trigger: event.target.value })} className="h-11" />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="h-11" disabled={!scannerIsNative() || busy} onClick={() => void testScan()}>
          {busy ? "Scanning…" : "Test scan"}
        </Button>
        <Button type="button" variant="outline" className="h-11 bg-white" onClick={() => update(DEFAULT_SCANNER_SETTINGS)}>
          N60B defaults
        </Button>
      </div>
      {result ? <p className="text-sm text-[#1c3144]" role="status">{result}</p> : null}
      <p className="text-sm leading-5 text-[#52616c]">
        On the N60B, open Scan Setting and set output to Broadcast. Action {DEFAULT_SCANNER_SETTINGS.action}. Key {DEFAULT_SCANNER_SETTINGS.extra}. The side buttons and the handle trigger then reach every screen.
      </p>
      <p className="text-sm leading-5 text-[#52616c]" data-testid="ios-camera-note">
        On an iPhone home-screen app, the blue scan button opens the rear camera and reads the barcode. A light button shows when the phone can turn the torch on.
      </p>
    </div>
  );
}
