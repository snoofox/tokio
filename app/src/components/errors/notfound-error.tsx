import React from "react";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import NotFoundSvg from "@/assets/svg/undraw_not-found_6bgl.svg";

interface NotFoundErrorProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  onBack?: () => void;
  showBackButton?: boolean;
}

export const NotFoundError: React.FC<NotFoundErrorProps> = ({
  title = "Not Found",
  message = "The content you're looking for doesn't exist or has been removed.",
  onRetry,
  onBack,
  showBackButton = true,
}) => {
  return (
    <Box
      flex={1}
      backgroundColor="background"
      justifyContent="center"
      alignItems="center"
      padding="xl"
    >
      <NotFoundSvg width={200} height={150} style={{ marginBottom: 24 }} />

      <Text variant="header" textAlign="center">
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

      <Box marginTop="xl" flexDirection="row" gap="m">
        {onRetry && <Button onPress={onRetry} label="Try again" variant="outline" />}
        {showBackButton && onBack && <Button onPress={onBack} label="Go back" />}
      </Box>
    </Box>
  );
};
