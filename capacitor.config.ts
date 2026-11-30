import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.stockpilot.app",
  appName: "StockPilot",
  webDir: "public",
  server: {
    url: "http://20.101.21.27:3000",
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
