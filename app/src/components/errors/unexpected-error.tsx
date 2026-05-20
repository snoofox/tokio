import React from "react";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import FilesMissingSvg from "@/assets/svg/undraw_files-missing_ntwe.svg";

export interface UnexpectedErrorProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  onBack?: () => void;
  showBackButton?: boolean;
}

export class UnexpectedErrorClass extends Error {
  constructor(message = "An unexpected error occurred.") {
    super(message);
    this.name = "UnexpectedError";
  }
}

export const UnexpectedError: React.FC<UnexpectedErrorProps> = ({
  title = "Unexpected Error",
  message = "Something went wrong that we didn't expect. Please try again.",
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
      <FilesMissingSvg width={200} height={200} style={{ marginBottom: 24 }} />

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
