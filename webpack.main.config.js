module.exports = {
  devtool: 'source-map',
  entry: './src/main.js',
  module: {
    rules: require('./webpack.rules'),
  },
};
