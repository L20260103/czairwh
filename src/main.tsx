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
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    console.info("CZ_APP_READY");
  });
});
