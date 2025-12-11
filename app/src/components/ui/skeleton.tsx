import React from "react";
import { useEffect, useRef } from "react";
import { Animated, DimensionValue } from "react-native";
import { Box } from "./primitives";
import { BoxProps } from "@shopify/restyle";
import { Theme } from "@/theme";

interface SkeletonProps extends Omit<BoxProps<Theme>, "children"> {
  w?: DimensionValue;
  h?: DimensionValue;
  circle?: boolean;
}

export const Skeleton = ({
  w = "100%",
  h = 16,
  circle = false,
  ...rest
}: SkeletonProps) => {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Box
      {...rest}
      style={{ width: w, height: h }}
      backgroundColor="muted"
      overflow="hidden"
      borderRadius={circle ? "full" : "s"}
    >
      <Animated.View
        style={{
          flex: 1,
          backgroundColor: "rgba(255, 255, 255, 0.5)",
          opacity,
        }}
      />
    </Box>
  );
};
