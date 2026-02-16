import React from "react";
import { View, StyleSheet } from "react-native";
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
}

export const ShadowBox = ({
  children,
  shadowColor = "shadow",
  offset = 4,
  borderRadius = "s",
  backgroundColor = "card",
  borderColor = "border",
  borderWidth = 3,
  padding = "m",
}: ShadowBoxProps) => {
  return (
    <View style={styles.container}>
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
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    // We need to add margin to the container so the absolute shadow doesn't get clipped
    // The margin should match the offset
    marginBottom: 4,
    marginRight: 4,
  },
});
