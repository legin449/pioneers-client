module.exports = {
  packagerConfig: {
    appBundleId: 'com.pioneers.client',
    icon: 'build/icons/mac_icon.icns',
    osxSign: {
      identity: '-',
      entitlements: 'build/macos/entitlements.mac.plist',
      entitlementsInherit: 'build/macos/entitlements.mac.plist',
    },
    extendInfo: {
      NSMicrophoneUsageDescription: 'Нужно для голосовых звонков',
      NSCameraUsageDescription: 'Нужно для видео звонков',
    },
    asar: {
      unpack: '**/*.node',
    },
    extraResource: [
      'build/modules',
    ],
  },
  rebuildConfig: {},
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: {},
    },
    {
      name: '@electron-forge/maker-dmg',
      platforms: ['darwin'],
    },
    {
      name: '@electron-forge/maker-zip',
      platforms: ['linux'],
    },
  ],
  plugins: [
    {
      name: '@electron-forge/plugin-auto-unpack-natives',
      config: {},
    },
    {
      name: '@electron-forge/plugin-webpack',
      config: {
        mainConfig: './webpack.main.config.js',
        renderer: {
          config: './webpack.renderer.config.js',
          entryPoints: [
            {
              html: './src/index.html',
              js: './src/renderer.js',
              name: 'main_window',
              preload: {
                js: './src/preload.js',
              },
            },
          ],
        },
      },
    },
  ],
};
