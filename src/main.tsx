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
  const nodes: Element[] = [];
  if (document.scrollingElement) nodes.push(document.scrollingElement);
  document.querySelectorAll("[data-scroll-root]").forEach((node) => nodes.push(node));
  let top = 0;
  let range = 0;
  for (const node of nodes) {
    if (!(node instanceof HTMLElement)) continue;
    range = Math.max(range, node.scrollHeight - node.clientHeight);
    top = Math.max(top, node.scrollTop || 0);
  }
  console.info(`CZ_SCROLL ${Math.round(top)} ${Math.round(range)}`);
}

window.addEventListener("scroll", reportScroll, true);
window.addEventListener("touchend", () => reportScroll(), { passive: true });

requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    console.info("CZ_APP_READY");
    reportScroll();
  });
});
