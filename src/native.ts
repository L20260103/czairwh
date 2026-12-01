import { Capacitor } from "@capacitor/core";

/** Android shell: back button, status bar, and keyboard. No-op in the browser. */
export function startNativeShell(): void {
  if (!Capacitor.isNativePlatform()) return;
  void import("@capacitor/app").then(({ App }) => {
    void App.addListener("backButton", () => {
      if (window.history.length > 1) window.history.back();
      else void App.exitApp();
    });
  });
  void import("@capacitor/status-bar").then(({ StatusBar, Style }) => {
    void StatusBar.setBackgroundColor({ color: "#12609e" });
    void StatusBar.setStyle({ style: Style.Light });
  });
  void import("@capacitor/keyboard").then(({ Keyboard, KeyboardResize }) => {
    void Keyboard.setResizeMode({ mode: KeyboardResize.Body });
  });
}
