import { Capacitor } from "@capacitor/core";

/** Android shell: back, system bars, keyboard, and a focused WebView for the hardware scanner. */
export function startNativeShell(): void {
  if (!Capacitor.isNativePlatform()) return;
  void import("@capacitor/app").then(({ App }) => {
    void App.addListener("backButton", () => {
      const hash = window.location.hash.replace(/^#/, "");
      const path = (hash.split("?")[0] || "/").replace(/\/$/, "") || "/";
      const hasQuery = hash.includes("?");
      if (hasQuery || path !== "/") {
        if (window.history.length > 1) window.history.back();
        else window.location.hash = "#/";
        return;
      }
      void App.exitApp();
    });
  });
  void import("@capacitor/status-bar").then(({ StatusBar, Style }) => {
    void StatusBar.setOverlaysWebView({ overlay: false });
    void StatusBar.setBackgroundColor({ color: "#12609e" });
    // Light icons on the navy bar.
    void StatusBar.setStyle({ style: Style.Dark });
  });
  void import("@capacitor/keyboard").then(({ Keyboard, KeyboardResize }) => {
    void Keyboard.setResizeMode({ mode: KeyboardResize.Body });
  });
}
