import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.soundlex.app',
  appName: 'Soundlex',
  webDir: 'dist',
  android: {
    backgroundColor: '#08090f',
    allowMixedContent: true
  }
}

export default config
