import type { CapacitorConfig } from '@capacitor/cli';

// Merge the "plugins" block into YOUR existing capacitor.config.ts
// (keep your appId / appName / webDir / server values as they are).
const config: CapacitorConfig = {
  appId: 'YOUR.APP.ID',
  appName: 'Sahensha e-Sport',
  webDir: 'dist',
  backgroundColor: '#0a0f12',
  plugins: {
    Keyboard: {
      // Android already resizes the window (adjustResize). If Capacitor resizes
      // too, the height is cut twice = white box + floating nav bar.
      resize: 'none',
    },
  },
};

export default config;
