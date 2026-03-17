import React from "react";
import { View, StyleSheet, DimensionValue } from "react-native";
import { Theme } from "@/theme";
import { Box } from "./primitives";

export interface ShadowBoxProps {
  children: React.ReactNode;
  backgroundColor?: keyof Theme["colors"];
  borderRadius?: keyof Theme["borderRadii"];
  padding?: keyof Theme["spacing"];
  marginBottom?: keyof Theme["spacing"];
  marginTop?: keyof Theme["spacing"];
  marginHorizontal?: keyof Theme["spacing"];
  marginVertical?: keyof Theme["spacing"];
  flex?: number;
  width?: DimensionValue;
}

export const ShadowBox = ({
  children,
  backgroundColor = "card",
  borderRadius = "m",
  padding = "m",
  marginBottom,
  marginTop,
  marginHorizontal,
  marginVertical,
  flex,
  width,
}: ShadowBoxProps) => {
  return (
    <Box
      backgroundColor={backgroundColor}
      borderRadius={borderRadius}
      padding={padding}
      marginBottom={marginBottom}
      marginTop={marginTop}
      marginHorizontal={marginHorizontal}
      marginVertical={marginVertical}
      flex={flex}
      width={width}
      style={styles.shadow}
    >
      {children}
    </Box>
  );
};

const styles = StyleSheet.create({
  shadow: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
});
