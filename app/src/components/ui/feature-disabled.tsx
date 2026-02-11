import React from "react";
import { StyleSheet } from "react-native";
import { Box, Text } from "./primitives";
import { Button } from "./button";
import AccessDeniedSvg from "@/assets/svg/undraw_access-denied_krem.svg";
import { router } from "expo-router";

interface FeatureDisabledProps {
  featureName: string;
  message?: string;
  onBack?: () => void;
}

export const FeatureDisabled: React.FC<FeatureDisabledProps> = ({
  featureName,
  message = "This feature is currently undergoing maintenance or has been temporarily disabled.",
  onBack,
}) => {
  return (
    <Box
      flex={1}
      alignItems="center"
      justifyContent="center"
      padding="xl"
      backgroundColor="background"
    >
      <Box width="100%" height={250} marginBottom="xl" alignItems="center" justifyContent="center">
        <AccessDeniedSvg width="100%" height="100%" />
      </Box>
      <Text variant="subheader" textAlign="center" marginBottom="m">
        {featureName} Disabled
      </Text>
      <Text variant="body" textAlign="center" color="mutedForeground" marginBottom="xl">
        {message}
      </Text>
      <Button
        label="Go Back"
        onPress={onBack || (() => router.back())}
        variant="primary"
        style={styles.button}
      />
    </Box>
  );
};

const styles = StyleSheet.create({
  button: {
    minWidth: 200,
    alignSelf: "center",
  },
});
