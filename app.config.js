module.exports = ({ config }) => ({
  ...config,
  web: {
    ...config.web,
    output: process.env.EXPO_WEB_OUTPUT || config.web?.output,
  },
});
