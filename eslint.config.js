const prettierConfig = require('eslint-config-prettier');

module.exports = [
  {
    ignores: ['node_modules/**', 'dist/**', 'build/**']
  },
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: {
        browser: true,
        window: true,
        document: true,
        console: true,
        setTimeout: true,
        clearTimeout: true,
        setInterval: true,
        clearInterval: true,
        WebSocket: true,
        RTCPeerConnection: true,
        RTCSessionDescription: true,
        MediaStream: true,
        MediaStreamTrack: true,
        AudioContext: true,
        navigator: true,
        localStorage: true,
        WeakSet: true,
        Math: true,
        Date: true,
        JSON: true,
        Promise: true,
        Object: true,
        Array: true,
        String: true,
        Boolean: true,
        Number: true,
        Map: true,
        Set: true,
        require: true,
        module: true,
        exports: true,
        __dirname: true,
        app: true
      }
    },
    rules: {
      ...prettierConfig.rules,
      'no-case-declarations': 'off',
      'no-mixed-spaces-and-tabs': 'off',
      'no-undef': 'off',
      'no-unused-vars': 'off',
      'no-console': 'off'
    }
  }
];
