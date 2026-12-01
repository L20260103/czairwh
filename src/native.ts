import { Capacitor } from "@capacitor/core";

/** Android shell: predictive back, edge-to-edge bars, keyboard, and a focused WebView. */
export function startNativeShell(): void {
  if (!Capacitor.isNativePlatform()) return;
  void import("@capacitor/app").then(({ App }) => {
    const pane = () => document.querySelector(".item-pane");
    const overlay = () => document.querySelector("[data-slot='dialog-content'], [data-slot='sheet-content']");

    function atRoot(): boolean {
      const hash = window.location.hash.replace(/^#/, "");
      const path = (hash.split("?")[0] || "/").replace(/\/$/, "") || "/";
      return path === "/" && !hash.includes("?") && !overlay() && !pane();
    }

    function goBackInApp() {
      if (window.history.length > 1) window.history.back();
      else window.location.hash = "#/";
    }

    function dismissOverlay() {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    }

    let frame = 0;
    const syncBack = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const preview = Boolean(pane()) && !overlay();
        void App.toggleBackButtonHandler({ enabled: !atRoot() });
        void App.toggleEdgeGestureHandler({ enabled: preview });
      });
    };

    void App.addListener("backButton", () => {
      if (overlay()) {
        dismissOverlay();
        return;
      }
      if (atRoot()) {
        void App.exitApp();
        return;
      }
      goBackInApp();
    });

    void App.addListener("edgeGesture", (event) => {
      const item = pane();
      if (!(item instanceof HTMLElement)) return;
      const progress = event.progress ?? 0;
      if (event.phase === "start" || event.phase === "progress") {
        item.style.transition = "none";
        item.style.transform = `translate3d(${Math.round(progress * 100)}%, 0, 0)`;
        return;
      }
      if (event.phase === "cancel") {
        item.style.transition = "transform 200ms cubic-bezier(0.22, 1.08, 0.36, 1)";
        item.style.transform = "";
        return;
      }
      item.style.transition = "transform 180ms cubic-bezier(0.05, 0.7, 0.1, 1)";
      item.style.transform = "translate3d(100%, 0, 0)";
      window.setTimeout(goBackInApp, 160);
    });

    window.addEventListener("hashchange", syncBack);
    const observer = new MutationObserver(syncBack);
    observer.observe(document.body, { childList: true, subtree: true });
    syncBack();
  });
  void import("@capacitor/status-bar").then(({ StatusBar, Style }) => {
    void StatusBar.setOverlaysWebView({ overlay: true });
    const apply = () => {
      const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
    };
    apply();
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", apply);
  });
  void import("@capacitor/keyboard").then(({ Keyboard, KeyboardResize }) => {
    void Keyboard.setResizeMode({ mode: KeyboardResize.Body });
  });
}
