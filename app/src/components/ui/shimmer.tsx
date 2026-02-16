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
import { Box } from "./primitives";

interface ShimmerProps extends ViewProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
}

export const Shimmer = ({ width = "100%", height = 20, borderRadius = 4, style }: ShimmerProps) => {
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
      <Animated.View style={[StyleSheet.absoluteFill, animatedStyle]}>
        <LinearGradient
          colors={["transparent", "rgba(255, 255, 255, 0.2)", "transparent"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </Box>
  );
};
