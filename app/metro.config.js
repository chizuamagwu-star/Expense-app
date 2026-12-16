// Metro (the bundler) settings. Expo's defaults, plus one fix: the PDF library (pdf-lib) uses tslib, whose
// "import" entry breaks in the web bundle ("Cannot destructure property '__extends'"). Point it at tslib's plain ES file.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
const resolveDefault = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (name === 'tslib') return { type: 'sourceFile', filePath: path.join(__dirname, 'node_modules/tslib/tslib.es6.js') };
  return (resolveDefault ?? context.resolveRequest)(context, name, platform);
};
module.exports = config;
