import React from "react";
import { Box, Text } from "./primitives";
import { BoxProps } from "@shopify/restyle";
import { Theme } from "@/theme";

type AlertVariant = "info" | "success" | "warning" | "error";

interface AlertProps extends Omit<BoxProps<Theme>, "children"> {
  variant?: AlertVariant;
  title?: string;
  msg: string;
}

export const Alert = ({
  variant = "info",
  title,
  msg,
  ...rest
}: AlertProps) => {
  const getVariantColors = (): {
    bg: keyof Theme["colors"];
    border: keyof Theme["colors"];
  } => {
    switch (variant) {
      case "success":
        return { bg: "muted", border: "success" };
      case "warning":
        return { bg: "muted", border: "warning" };
      case "error":
        return { bg: "muted", border: "destructive" };
      case "info":
      default:
        return { bg: "muted", border: "info" };
    }
  };

  const { bg, border } = getVariantColors();

  return (
    <Box
      {...rest}
      backgroundColor={bg}
      borderLeftWidth={4}
      borderLeftColor={border}
      padding="m"
      borderRadius="m"
    >
      {title && (
        <Text variant="subheader" marginBottom="xs">
          {title}
        </Text>
      )}
      <Text variant="body">{msg}</Text>
    </Box>
  );
};
