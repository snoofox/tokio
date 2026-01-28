import { Box } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import React, { memo, useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";

export const TypingDots = memo(({ theme }: { theme: Theme }) => {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );

    const a1 = anim(dot1, 0);
    const a2 = anim(dot2, 200);
    const a3 = anim(dot3, 400);

    a1.start();
    a2.start();
    a3.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [dot1, dot2, dot3]);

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
        {[dot1, dot2, dot3].map((dot, i) => (
          <Animated.View
            key={i}
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: theme.colors.mutedForeground,
              opacity: dot,
            }}
          />
        ))}
      </Box>
    </Box>
  );
});
