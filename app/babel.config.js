module.exports = function (api) {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
    plugins: ["react-native-reanimated/plugin"],
    env: {
      production: {
        plugins: [
          ["babel-plugin-react-remove-properties", { properties: ["testID", "data-testid"] }]
        ]
      }
    }
  };
};
