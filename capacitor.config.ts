import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.stockpilot.app",
  appName: "StockPilot",
  webDir: "public",
  server: {
    url: "https://lending-exhibit-barcelona-visitors.trycloudflare.com",
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
