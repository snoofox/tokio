import React from "react";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import AccessDeniedSvg from "@/assets/svg/undraw_access-denied_krem.svg";

interface UnauthorizedErrorProps {
  title?: string;
  message?: string;
  onAction?: () => void;
  actionLabel?: string;
}

export const UnauthorizedError: React.FC<UnauthorizedErrorProps> = ({
  title = "Access Denied",
  message = "Your session has expired or you don't have permission to view this.",
  onAction,
  actionLabel = "Log in",
}) => {
  return (
    <Box
      flex={1}
      backgroundColor="background"
      justifyContent="center"
      alignItems="center"
      padding="xl"
    >
      <AccessDeniedSvg width={200} height={200} style={{ marginBottom: 24 }} />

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

      {onAction && (
        <Box marginTop="xl" width="100%" maxWidth={300}>
          <Button onPress={onAction} label={actionLabel} block />
        </Box>
      )}
    </Box>
  );
};
