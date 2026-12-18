import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.breev.mobile",
  appName: "Breev",
  webDir: "dist",
  server: { androidScheme: "https", iosScheme: "capacitor" },
  ios: { allowsLinkPreview: false },
  plugins: { SplashScreen: { launchShowDuration: 500, backgroundColor: "#E1F3EB", showSpinner: false } },
};

export default config;
