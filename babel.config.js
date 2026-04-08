module.exports = function (api) {
  const isJest = api.env('test');
  if (isJest) {
    api.cache(false);
  } else {
    api.cache(true);
  }
  return {
    presets: [
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
    ],
    plugins: isJest ? [] : ['nativewind/babel'],
  };
};
