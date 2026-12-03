import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.czair.warehouse",
  appName: "Coolzone Warehouse",
  webDir: "dist",
  backgroundColor: "#f6f6f8",
  server: {
    url: "https://l20260103.github.io/czairwh/",
    androidScheme: "https",
    errorPath: "index.html",
    allowNavigation: ["l20260103.github.io"],
  },
  android: {
    backgroundColor: "#f6f6f8",
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      insetsHandling: "native",
      style: "DEFAULT",
      initialViewportFitValueHint: "cover",
    },
  },
};

export default config;
