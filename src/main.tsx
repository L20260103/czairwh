import { createRoot } from "react-dom/client";

import { startNativeShell } from "@/native";
import { App } from "./App";
import "./index.css";

startNativeShell();

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Missing the page root.");

createRoot(rootElement).render(<App />);
