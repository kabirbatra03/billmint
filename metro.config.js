const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = resolveRequest ?? context.resolveRequest;
  const environment = context.customResolverOptions?.environment;
  if (moduleName === 'better-sqlite3' && (environment === 'node' || environment === 'react-server')) {
    return {
      type: 'sourceFile',
      filePath: require.resolve('./db/better-sqlite3-runtime'),
    };
  }
  if (moduleName === '@better-auth/core/instrumentation') {
    // Use Better Auth's no-op tracing entry point without its optional Node telemetry peer.
    return resolve({
      ...context,
      unstable_conditionNames: ['browser', ...context.unstable_conditionNames],
    }, moduleName, platform);
  }
  return resolve(context, moduleName, platform);
};

module.exports = withNativeWind(config, {
  input: './global.css',
  inlineRem: false,
});
