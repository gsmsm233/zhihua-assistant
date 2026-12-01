import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.zhihua.assistant',
  appName: '智化小助手',
  webDir: 'dist',
  backgroundColor: '#f1f4ef',
  android: {
    backgroundColor: '#f1f4ef',
    allowMixedContent: true,
  },
  server: {
    androidScheme: 'https',
    cleartext: true,
  },
};

export default config;
