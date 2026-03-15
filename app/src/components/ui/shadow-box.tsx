import React from "react";
import { View, StyleSheet, ViewStyle, DimensionValue } from "react-native";
import { Theme } from "@/theme";
import { Box } from "./primitives";

export interface ShadowBoxProps {
  children: React.ReactNode;
  shadowColor?: keyof Theme["colors"];
  offset?: number;
  borderRadius?: keyof Theme["borderRadii"];
  backgroundColor?: keyof Theme["colors"];
  borderColor?: keyof Theme["colors"];
  borderWidth?: number;
  padding?: keyof Theme["spacing"];
  marginBottom?: keyof Theme["spacing"] | number;
  marginTop?: keyof Theme["spacing"] | number;
  marginHorizontal?: keyof Theme["spacing"] | number;
  marginVertical?: keyof Theme["spacing"] | number;
  flex?: number;
  width?: DimensionValue;
}

export const ShadowBox = ({
  children,
  shadowColor = "shadow",
  offset = 4,
  borderRadius = "s",
  backgroundColor = "card",
  borderColor = "border",
  borderWidth = 2,
  padding = "m",
  marginBottom,
  marginTop,
  marginHorizontal,
  marginVertical,
  flex,
  width,
}: ShadowBoxProps) => {
  const containerStyle: ViewStyle = {
    marginBottom: typeof marginBottom === "number" ? marginBottom : 0,
    marginTop: typeof marginTop === "number" ? marginTop : 0,
    marginHorizontal: typeof marginHorizontal === "number" ? marginHorizontal : 0,
    marginVertical: typeof marginVertical === "number" ? marginVertical : 0,
    flex,
    width,
  };

  return (
    <View style={[styles.container, containerStyle]}>
      <Box
        marginBottom={typeof marginBottom === "string" ? (marginBottom as keyof Theme["spacing"]) : undefined}
        marginTop={typeof marginTop === "string" ? (marginTop as keyof Theme["spacing"]) : undefined}
        marginHorizontal={typeof marginHorizontal === "string" ? (marginHorizontal as keyof Theme["spacing"]) : undefined}
        marginVertical={typeof marginVertical === "string" ? (marginVertical as keyof Theme["spacing"]) : undefined}
      >
        {/* Shadow Layer */}
        <Box
          position="absolute"
          top={offset}
          left={offset}
          right={-offset}
          bottom={-offset}
          backgroundColor={shadowColor}
          borderRadius={borderRadius}
        />
        {/* Content Layer */}
        <Box
          backgroundColor={backgroundColor}
          borderWidth={borderWidth}
          borderColor={borderColor}
          borderRadius={borderRadius}
          padding={padding}
        >
          {children}
        </Box>
      </Box>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 4,
    marginRight: 4,
  },
});
