import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.kepi.inspectionrecord",
  appName: "Inspection Record",
  webDir: "capacitor-web",
  server: {
    // Active Wi-Fi LAN IP of PC Server (bound to 0.0.0.0:3000)
    url: "http://192.168.3.254:3000",
    cleartext: true,
    androidScheme: "http",
    allowNavigation: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "localhost", "*"],
    errorPath: "index.html",
  },
  android: {
    allowMixedContent: true,
    webContentsDebuggingEnabled: true,
  },
};

export default config;
