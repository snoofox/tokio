import React from "react";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import ConnectionLostSvg from "@/assets/svg/undraw_connection-lost_am29.svg";

interface RateLimitErrorProps {
  onRetry?: () => void;
  message?: string;
}

export const RateLimitError: React.FC<RateLimitErrorProps> = ({
  onRetry,
  message = "Too many requests. Take a breather and try again in a moment.",
}) => {
  return (
    <Box
      flex={1}
      backgroundColor="background"
      justifyContent="center"
      alignItems="center"
      padding="xl"
    >
      <ConnectionLostSvg width={200} height={200} style={{ marginBottom: 24 }} />

      <Text variant="header" textAlign="center" marginTop="xl">
        Slow down there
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
  );
};
