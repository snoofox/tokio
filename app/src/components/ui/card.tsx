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
          borderWidth: 0,
          style: {
            shadowColor: "#000000",
            shadowOpacity: 0.08,
            shadowOffset: { width: 0, height: 4 },
            shadowRadius: 8,
            elevation: 3,
          },
        };
      case "outlined":
        return {
          backgroundColor: "transparent" as const,
          borderWidth: 1,
          borderColor: "border" as const,
        };
      case "flat":
      default:
        return {
          backgroundColor: "card" as const,
          borderWidth: 0.5,
          borderColor: "border" as const,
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
