import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.czair.warehouse",
  appName: "Coolzone Warehouse",
  webDir: "dist",
  backgroundColor: "#f2f2f6",
  android: {
    backgroundColor: "#f2f2f6",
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
