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
          borderWidth: 3,
          borderColor: "border" as const,
          style: {
            shadowColor: "#000000",
            shadowOpacity: 1,
            shadowOffset: { width: 4, height: 4 },
            shadowRadius: 0,
            elevation: 4,
          },
        };
      case "outlined":
        return {
          backgroundColor: "transparent" as const,
          borderWidth: 3,
          borderColor: "border" as const,
        };
      case "flat":
      default:
        return {
          backgroundColor: "card" as const,
          borderWidth: 2,
          borderColor: "border" as const,
        };
    }
  };

  const variantProps = getVariantProps();

  return (
    <Box borderRadius="s" padding="m" {...variantProps} {...props}>
      {children}
    </Box>
  );
};
