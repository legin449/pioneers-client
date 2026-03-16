const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

module.exports = {
  packagerConfig: {
    appBundleId: 'com.pioneers.client',
    osxSign: false,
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
  hooks: {
    postPackage: async (_forgeConfig, options) => {
      if (process.platform !== 'darwin') {
        return;
      }

      const outputPaths = Array.isArray(options?.outputPaths) ? options.outputPaths : [];
      for (const outputPath of outputPaths) {
        const appEntries = fs.readdirSync(outputPath).filter((name) => name.endsWith('.app'));
        for (const appEntry of appEntries) {
          const appPath = path.join(outputPath, appEntry);
          execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], {
            stdio: 'inherit',
          });
        }
      }
    },
  },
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
