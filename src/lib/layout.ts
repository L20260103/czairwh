import { useSyncExternalStore } from "react";

export type AppLayout = "phone" | "tablet" | "desktop";

function readLayout(): AppLayout {
  if (typeof window === "undefined") return "desktop";
  const width = window.innerWidth;
  if (width >= 1024) return "desktop";
  if (width >= 768) return "tablet";
  return "phone";
}

function subscribe(listener: () => void) {
  window.addEventListener("resize", listener);
  window.addEventListener("orientationchange", listener);
  window.visualViewport?.addEventListener("resize", listener);
  return () => {
    window.removeEventListener("resize", listener);
    window.removeEventListener("orientationchange", listener);
    window.visualViewport?.removeEventListener("resize", listener);
  };
}

/** Phone under 768, tablet through 1023 (opened fold), desktop from 1024. */
export function useAppLayout(): AppLayout {
  return useSyncExternalStore(subscribe, readLayout, () => "desktop");
}
