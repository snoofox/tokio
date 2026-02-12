import React from "react";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import WarningSvg from "@/assets/svg/undraw_warning_tl76.svg";

interface FeatureDisabledErrorProps {
  message?: string;
  onBack?: () => void;
}

export const FeatureDisabledError: React.FC<FeatureDisabledErrorProps> = ({
  message = "This feature is currently disabled or undergoing maintenance.",
  onBack,
}) => {
  return (
    <Box
      flex={1}
      backgroundColor="background"
      justifyContent="center"
      alignItems="center"
      padding="xl"
    >
      <WarningSvg width={200} height={200} style={{ marginBottom: 24 }} />

      <Text variant="header" textAlign="center" marginTop="xl">
        Feature Unavailable
      </Text>

      <Text
        variant="body"
        color="mutedForeground"
        marginTop="s"
        textAlign="center"
        paddingHorizontal="xl"
      >
        {message}
      </Text>

      {onBack && (
        <Box marginTop="xl" width="100%" maxWidth={300}>
          <Button onPress={onBack} label="Go back" block />
        </Box>
      )}
    </Box>
  );
};
