import React from "react";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import ConnectionLostSvg from "@/assets/svg/undraw_connection-lost_am29.svg";
import { SafeAreaView } from "react-native-safe-area-context";
import theme from "@/theme";

interface NetworkErrorProps {
  onRetry?: () => void;
  message?: string;
}

export const NetworkError: React.FC<NetworkErrorProps> = ({
  onRetry,
  message = "Unable to connect to the server. Please check your internet connection.",
}) => {
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "bottom", "left", "right"]}
    >
      <Box
        flex={1}
        backgroundColor="background"
        justifyContent="center"
        alignItems="center"
        padding="xl"
      >
        <ConnectionLostSvg width={200} height={200} style={{ marginBottom: 24 }} />

        <Text variant="header" textAlign="center" marginTop="xl">
          Connection Lost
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

        {onRetry && (
          <Box marginTop="xl" width="100%" maxWidth={300}>
            <Button onPress={onRetry} label="Try again" block />
          </Box>
        )}
      </Box>
    </SafeAreaView>
  );
};
