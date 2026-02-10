const {
  getSentryExpoConfig
} = require("@sentry/react-native/metro");

const config = getSentryExpoConfig(__dirname);
const { transformer, resolver } = config;

if (transformer && resolver) {
  config.transformer = {
    ...transformer,
    babelTransformerPath: require.resolve("react-native-svg-transformer"),
  };
  config.resolver = {
    ...resolver,
    assetExts: resolver.assetExts?.filter((ext) => ext !== "svg"),
    sourceExts: [...(resolver.sourceExts || []), "svg", "mjs"],
  };
}

module.exports = config;