module.exports = {
  module: {
    rules: [
      ...require('./webpack.rules'),
      {
        test: /\.css$/,
        use: [{ loader: 'style-loader' }, { loader: 'css-loader' }],
      },
    ],
  },
};
