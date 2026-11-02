const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');
const config = getDefaultConfig(__dirname);
// The generated assembly is deliberately not another pnpm workspace package.
// Metro must still see the real pnpm dependency targets outside its directory.
const workspace = path.resolve(__dirname, '../..');
config.watchFolders = [
  path.join(workspace, 'node_modules'),
  path.join(workspace, 'lib'),
  path.join(workspace, 'artifacts/butterfield/node_modules'),
];
config.resolver.nodeModulesPaths = [
  path.join(__dirname, 'node_modules'),
  path.resolve(__dirname, '../../node_modules'),
];
const previous = config.resolver.resolveRequest;
const adapters = {
  'expo-file-system': 'file-system.web.js',
  'expo-file-system/legacy': 'file-system.web.js',
  'expo-sharing': 'sharing.web.js',
  'expo-print': 'print.web.js',
  '@react-native-community/datetimepicker': 'date-time-picker.web.js',
  '@stripe/stripe-react-native': 'stripe-react-native-web.js',
};
config.resolver.resolveRequest = (context, name, platform) => {
  if (platform === 'web' && adapters[name]) {
    return { filePath: path.join(__dirname, 'stubs', adapters[name]), type: 'sourceFile' };
  }
  return previous ? previous(context, name, platform) : context.resolveRequest(context, name, platform);
};
module.exports = config;
