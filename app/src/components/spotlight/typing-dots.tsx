import { Theme } from "@/theme";
import React, { memo, useEffect } from "react";
import { View } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withDelay,
  Easing,
} from "react-native-reanimated";

const Dot = ({ delay, color }: { delay: number; color: string }) => {
  const y = useSharedValue(0);

  useEffect(() => {
    y.value = withDelay(
      delay,
      withRepeat(withTiming(-7, { duration: 380, easing: Easing.inOut(Easing.quad) }), -1, true),
    );
  }, [delay, y]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  return (
    <Animated.View
      style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }, style]}
    />
  );
};

export const TypingDots = memo(({ theme }: { theme: Theme }) => (
  <View style={{ paddingHorizontal: 16, paddingVertical: 8, alignItems: "flex-start" }}>
    <View
      style={{
        backgroundColor: theme.colors.card,
        borderRadius: 20,
        borderBottomLeftRadius: 4,
        paddingHorizontal: 14,
        paddingVertical: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
      }}
    >
      <Dot delay={0} color={theme.colors.primary} />
      <Dot delay={150} color={theme.colors.primary} />
      <Dot delay={300} color={theme.colors.primary} />
    </View>
  </View>
));

TypingDots.displayName = "TypingDots";
