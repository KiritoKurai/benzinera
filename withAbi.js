const { withGradleProperties } = require('@expo/config-plugins');
module.exports = (config) => withGradleProperties(config, (c) => {
  c.modResults = c.modResults.filter((i) => !(i.type === 'property' && i.key === 'reactNativeArchitectures'));
  c.modResults.push({ type: 'property', key: 'reactNativeArchitectures', value: 'arm64-v8a' });
  return c;
});
