module.exports = {
    devtool: 'source-map', // НЕ 'eval-source-map' (требует unsafe-eval)
  devServer: {
    // CSP disabled
  },
  /**
   * This is the main entry point for your application, it's the first file
   * that runs in the main process.
   */
  entry: './src/main.js',
  // Put your normal webpack config below here
  module: {
    rules: require('./webpack.rules'),
  },
};
