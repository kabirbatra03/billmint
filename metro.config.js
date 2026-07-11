// Learn more: https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Redirect the native @libsql/client (which pulls a platform .node binding Metro
// can't bundle) to the pure-fetch web client. We only ever talk to remote Turso
// over HTTP from server routes, so the web client is the correct one anyway.
// This also covers @libsql/kysely-libsql, which imports "@libsql/client".
const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '@libsql/client') {
    return context.resolveRequest(context, '@libsql/client/web', platform);
  }
  return originalResolveRequest
    ? originalResolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
