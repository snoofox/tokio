import React, { useEffect } from "react";
import { StyleSheet, ViewProps, DimensionValue } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { Box } from "./primitives";

interface ShimmerProps extends ViewProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
}

export const Shimmer = ({ width = "100%", height = 20, borderRadius = 4, style }: ShimmerProps) => {
  const theme = useTheme<Theme>();
  const shimmerValue = useSharedValue(-1);

  useEffect(() => {
    shimmerValue.value = withRepeat(
      withTiming(1, {
        duration: 1000,
        easing: Easing.bezier(0.4, 0, 0.6, 1),
      }),
      -1,
      false,
    );
  }, [shimmerValue]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: shimmerValue.value * (typeof width === "number" ? width : 400),
      },
    ],
  }));

  return (
    <Box
      style={[{ width, height, borderRadius, overflow: "hidden" }, style]}
      backgroundColor="muted"
    >
      <Animated.View testID="shimmer-view" style={[StyleSheet.absoluteFill, animatedStyle]}>
        <LinearGradient
          colors={[
            "transparent",
            theme.colors.background === "#0A0A0A"
              ? "rgba(255, 255, 255, 0.05)"
              : "rgba(255, 255, 255, 0.3)",
            "transparent",
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </Box>
  );
};
