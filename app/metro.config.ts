import { getDefaultConfig } from "expo/metro-config";

const config = getDefaultConfig(__dirname);

const { transformer, resolver } = config;

if (transformer && resolver) {
  config.transformer = {
    ...transformer,
    babelTransformerPath: require.resolve("react-native-svg-transformer"),
  };
  config.resolver = {
    ...resolver,
    assetExts: resolver.assetExts?.filter((ext: string) => ext !== "svg"),
    sourceExts: [...(resolver.sourceExts || []), "svg", "mjs"],
  };
}

export default config;
