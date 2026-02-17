import React from "react";
import { BoxProps } from "@shopify/restyle";
import { Box } from "./primitives";
import { Theme } from "@/theme";
import { ShadowBox, ShadowBoxProps } from "./shadow-box";

interface CardProps extends BoxProps<Theme> {
  children: React.ReactNode;
  variant?: "elevated" | "flat" | "outlined";
}

export const Card = ({ children, variant = "flat", ...props }: CardProps) => {
  if (variant === "elevated") {
    return <ShadowBox {...(props as ShadowBoxProps)}>{children}</ShadowBox>;
  }

  const getVariantProps = () => {
    switch (variant) {
      case "outlined":
        return {
          backgroundColor: "transparent" as const,
          borderWidth: 2,
          borderColor: "border" as const,
        };
      case "flat":
      default:
        return {
          backgroundColor: "card" as const,
          borderWidth: 0,
          borderColor: "transparent" as const,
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
