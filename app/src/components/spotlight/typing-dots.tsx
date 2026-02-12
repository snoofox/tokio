import { Box } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import React, { memo, useEffect } from "react";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  withDelay,
  Easing,
} from "react-native-reanimated";

const Dot = ({ delay, color }: { delay: number; color: string }) => {
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 600, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 600, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
  }, [delay, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: color,
        },
        animatedStyle,
      ]}
    />
  );
};

export const TypingDots = memo(({ theme }: { theme: Theme }) => {
  return (
    <Box marginVertical="s" paddingHorizontal="m">
      <Box
        backgroundColor="card"
        borderRadius="xl"
        borderBottomLeftRadius="s"
        paddingHorizontal="m"
        paddingVertical="s"
        alignSelf="flex-start"
        flexDirection="row"
        alignItems="center"
        gap="xs"
      >
        <Dot delay={0} color={theme.colors.mutedForeground} />
        <Dot delay={200} color={theme.colors.mutedForeground} />
        <Dot delay={400} color={theme.colors.mutedForeground} />
      </Box>
    </Box>
  );
});

TypingDots.displayName = "TypingDots";
