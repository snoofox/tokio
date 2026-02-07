import React, { useEffect } from "react";
import { DimensionValue } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Box } from "./primitives";
import { BoxProps } from "@shopify/restyle";
import { Theme } from "@/theme";

interface SkeletonProps extends Omit<BoxProps<Theme>, "children"> {
  w?: DimensionValue;
  h?: DimensionValue;
  circle?: boolean;
}

export const Skeleton = ({ w = "100%", h = 16, circle = false, ...rest }: SkeletonProps) => {
  const opacity = useSharedValue(0.3);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(withTiming(1, { duration: 800 }), withTiming(0.3, { duration: 800 })),
      -1,
      true,
    );
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Box
      {...rest}
      style={{ width: w, height: h }}
      backgroundColor="muted"
      overflow="hidden"
      borderRadius={circle ? "full" : "s"}
    >
      <Animated.View
        style={[
          {
            flex: 1,
            backgroundColor: "rgba(255, 255, 255, 0.5)",
          },
          animatedStyle,
        ]}
      />
    </Box>
  );
};
