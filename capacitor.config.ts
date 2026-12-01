import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.czair.warehouse",
  appName: "Coolzone Warehouse",
  webDir: "dist",
  backgroundColor: "#f6f6f8",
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
