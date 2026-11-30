import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.stockpilot.app",
  appName: "StockPilot",
  webDir: "public",
  server: {
    url: "https://perceived-address-likewise-tribes.trycloudflare.com",
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
