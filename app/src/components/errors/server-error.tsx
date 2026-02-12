import React from "react";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import ServerDownSvg from "@/assets/svg/undraw_server-down_lxs9.svg";

interface ServerErrorProps {
  onRetry?: () => void;
  message?: string;
  title?: string;
}

export const ServerError: React.FC<ServerErrorProps> = ({
  onRetry,
  message = "We couldn't load the data. Check your connection and try again.",
  title = "Something went wrong",
}) => {
  return (
    <Box
      flex={1}
      backgroundColor="background"
      justifyContent="center"
      alignItems="center"
      padding="xl"
    >
      <ServerDownSvg width={200} height={200} style={{ marginBottom: 24 }} />

      <Text variant="header" textAlign="center" marginTop="xl">
        {title}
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
