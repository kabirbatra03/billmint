const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Inserts `use_modular_headers!` into the iOS Podfile during prebuild.
 *
 * @react-native-google-signin pulls in GoogleSignIn 9.x → AppCheckCore /
 * GoogleUtilities / RecaptchaInterop, which are Swift pods that only expose
 * module maps (needed to import them as static libraries) when modular headers
 * are enabled. Without this, `pod install` fails during `expo prebuild`.
 */
module.exports = function withModularHeaders(config) {
  return withDangerousMod(config, [
    'ios',
    (config) => {
      const podfile = path.join(config.modRequest.platformProjectRoot, 'Podfile');
      let contents = fs.readFileSync(podfile, 'utf8');
      if (!contents.includes('use_modular_headers!')) {
        contents = contents.replace(
          /(target ['"][^'"]+['"] do\n)/,
          `$1  use_modular_headers!\n`,
        );
        fs.writeFileSync(podfile, contents);
      }
      return config;
    },
  ]);
};
