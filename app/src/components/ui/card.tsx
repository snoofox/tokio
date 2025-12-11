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
          backgroundColor: "cardPrimaryBackground",
          borderWidth: 0,
          shadowColor: "black",
          shadowOpacity: 0.08,
          shadowOffset: { width: 0, height: 4 },
          shadowRadius: 8,
          elevation: 3,
        } as const;
      case "outlined":
        return {
          backgroundColor: "transparent",
          borderWidth: 1,
          borderColor: "border",
        } as const;
      case "flat":
      default:
        return {
          backgroundColor: "cardPrimaryBackground",
          borderWidth: 0.5,
          borderColor: "border",
        } as const;
    }
  };

  return (
    <Box borderRadius="m" padding="m" {...getVariantProps()} {...props}>
      {children}
    </Box>
  );
};
