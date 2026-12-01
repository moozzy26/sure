import type { CapacitorConfig } from "@capacitor/cli";
const config: CapacitorConfig = {
  appId: "com.milo.personalcompanion",
  appName: "Milo",
  loggingBehavior: "none",
  webDir: "mobile-dist",
  android: { backgroundColor: "#f8f7f2" },
  plugins: {
    LocalNotifications: { smallIcon: "ic_stat_milo", iconColor: "#7762d7" },
  },
};
export default config;
