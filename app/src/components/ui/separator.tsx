import React from "react";
import { Box } from "./primitives";
import { BoxProps } from "@shopify/restyle";
import { Theme } from "@/theme";

interface SeparatorProps extends Omit<BoxProps<Theme>, "children"> {
  orientation?: "horizontal" | "vertical";
  thickness?: number;
}

export const Separator = ({
  orientation = "horizontal",
  thickness = 2,
  ...rest
}: SeparatorProps) => {
  const isHorizontal = orientation === "horizontal";

  return (
    <Box
      {...rest}
      backgroundColor="border"
      width={isHorizontal ? "100%" : thickness}
      height={isHorizontal ? thickness : "100%"}
    />
  );
};
