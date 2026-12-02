import { createRoot } from "react-dom/client";

import { startNativeShell } from "@/native";
import { App } from "./App";
import "./index.css";

startNativeShell();

document.addEventListener("visibilitychange", () => {
  document.documentElement.toggleAttribute("data-app-paused", document.hidden);
});

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Missing the page root.");

createRoot(rootElement).render(<App />);

function reportScroll() {
  const overlay = document.querySelector<HTMLElement>(
    ".item-pane, [data-slot='dialog-content'] [data-scroll-root], [data-slot='sheet-content'][data-scroll-root]",
  );
  const nodes: Element[] = [];
  if (overlay) nodes.push(overlay);
  else if (document.scrollingElement) nodes.push(document.scrollingElement);
  let top = 0;
  let range = 0;
  let scroller: HTMLElement | null = null;
  for (const node of nodes) {
    if (!(node instanceof HTMLElement)) continue;
    const room = node.scrollHeight - node.clientHeight;
    if (room >= range) {
      range = room;
      top = node.scrollTop || 0;
      scroller = node;
    }
  }
  let limit = window.innerHeight - 8;
  const capsule = document.querySelector("nav[aria-label='Mobile']");
  if (capsule instanceof HTMLElement) {
    const box = capsule.getBoundingClientRect();
    if (box.height > 20 && box.top > 80 && box.top < limit) limit = box.top - 4;
  }
  const actions = document.querySelector(".oui-detail-actions");
  if (actions instanceof HTMLElement) {
    const pinned = getComputedStyle(actions).position === "sticky" || getComputedStyle(actions).position === "fixed";
    const box = actions.getBoundingClientRect();
    if (pinned && box.height > 20 && box.top > 80 && box.top < limit) limit = box.top - 4;
  }
  const host = scroller && scroller !== document.scrollingElement && scroller !== document.documentElement ? scroller : document.querySelector("main");
  const last = host?.lastElementChild;
  const lastBottom = last ? Math.round(last.getBoundingClientRect().bottom) : -1;
  const list = document.querySelector(".oui-list");
  const listBottom = list ? Math.round(list.getBoundingClientRect().bottom) : -1;
  const layer = document.querySelector("[data-slot='dialog-content']")
    ? "dialog"
    : document.querySelector("[data-slot='sheet-content']")
      ? "sheet"
      : document.querySelector(".item-pane")
        ? "item"
        : "page";
  console.info(`CZ_SCROLL ${Math.round(top)} ${Math.round(range)} ${lastBottom} ${Math.round(limit)} ${listBottom} ${layer}`);
  const href = [...document.querySelectorAll("a")].map((link) => link.getAttribute("href") || "").find((value) => value.includes("item="));
  const material = href?.match(/item=([^&]+)/)?.[1];
  if (material) console.info(`CZ_ITEM ${decodeURIComponent(material)}`);
}

declare global {
  interface Window {
    __czReportScroll?: () => void;
  }
}

window.__czReportScroll = reportScroll;

window.addEventListener("scroll", reportScroll, true);
window.addEventListener("touchend", () => reportScroll(), { passive: true });

requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    console.info("CZ_APP_READY");
    reportScroll();
  });
});
