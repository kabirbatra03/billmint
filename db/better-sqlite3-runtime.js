const { createRequire } = require('node:module');
const { resolve } = require('node:path');

// The package must find and load its native binding through Node's require.
module.exports = createRequire(resolve('package.json'))('better-sqlite3');
