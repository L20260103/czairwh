import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.czair.warehouse",
  appName: "Coolzone Warehouse",
  webDir: "dist",
  backgroundColor: "#12609e",
  android: {
    backgroundColor: "#12609e",
    allowMixedContent: false,
  },
};

export default config;
