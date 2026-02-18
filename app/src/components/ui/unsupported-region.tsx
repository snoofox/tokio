import React from "react";
import { StyleSheet, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";
import { Box, Text } from "./primitives";
import { Button } from "./button";
import { Select } from "./select";
import { Region } from "@/types/api";
import LocationSearchSvg from "@/assets/svg/undraw_location-search_nesh.svg";
import { router } from "expo-router";
import { Theme } from "@/theme";

interface UnsupportedRegionProps {
  detectedRegion?: string;
  regions: Region[];
  onRegionSelect: (code: string) => void;
  onBack?: () => void;
}

export const UnsupportedRegion: React.FC<UnsupportedRegionProps> = ({
  detectedRegion,
  regions,
  onRegionSelect,
  onBack,
}) => {
  const theme = useTheme<Theme>();

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "bottom", "left", "right"]}
    >
      <Box flex={1} backgroundColor="background">
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Box
            width="100%"
            height={250}
            marginBottom="xl"
            alignItems="center"
            justifyContent="center"
          >
            <LocationSearchSvg width="100%" height="100%" />
          </Box>
          <Text variant="subheader" textAlign="center" marginBottom="m">
            Region Not Supported
          </Text>
          <Text variant="body" textAlign="center" color="mutedForeground" marginBottom="xl">
            We&apos;re sorry! Our product is not yet available in your region{" "}
            {detectedRegion ? `(${detectedRegion})` : ""}.
          </Text>

          <Box width="100%" marginBottom="xl">
            <Select
              label="Manually select a supported region"
              value=""
              onValueChange={onRegionSelect}
              options={regions.map((r) => ({ label: `${r.Name} (${r.Code})`, value: r.Code }))}
              placeholder="Select a region..."
            />
          </Box>

          <Button
            label="Go Back"
            onPress={onBack || (() => router.back())}
            variant="outline"
            style={styles.button}
          />
        </ScrollView>
      </Box>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  button: {
    minWidth: 200,
    alignSelf: "center",
  },
});
