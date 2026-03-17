import React from "react";
import { BoxProps } from "@shopify/restyle";
import { Box } from "./primitives";
import { Theme } from "@/theme";

interface CardProps extends BoxProps<Theme> {
  children: React.ReactNode;
  variant?: "elevated" | "flat" | "outlined";
}

export const Card = ({ children, variant = "flat", ...props }: CardProps) => {
  const getVariantProps = () => {
    switch (variant) {
      case "elevated":
        return {
          backgroundColor: "card" as const,
          style: {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.08,
            shadowRadius: 8,
            elevation: 3,
          },
        };
      case "outlined":
        return {
          backgroundColor: "transparent" as const,
          borderWidth: 1,
          borderColor: "muted" as const,
        };
      case "flat":
      default:
        return {
          backgroundColor: "card" as const,
        };
    }
  };

  const variantProps = getVariantProps();

  return (
    <Box borderRadius="m" padding="m" {...variantProps} {...props}>
      {children}
    </Box>
  );
};
