import { router, Stack } from "expo-router";
import { useEffect } from "react";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  Easing,
} from "react-native-reanimated";
import { Box, Text } from "@/components/ui/primitives";
import { useAuth } from "@/ctx/auth";
import { StatusBar } from "expo-status-bar";

export default function Index() {
  const { status } = useAuth();

  const fadeAnim = useSharedValue(0);
  const scaleAnim = useSharedValue(0.9);

  useEffect(() => {
    fadeAnim.value = withTiming(1, {
      duration: 800,
      easing: Easing.out(Easing.cubic),
    });
    scaleAnim.value = withSpring(1, {
      damping: 12,
      stiffness: 100,
    });

    const timer = setTimeout(() => {
      if (status === "unauthenticated") {
        router.replace("/login");
      } else if (status === "authenticated") {
        router.replace("/(tabs)/home");
      }
    }, 2500);

    return () => clearTimeout(timer);
  }, [status, fadeAnim, scaleAnim]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: fadeAnim.value,
    transform: [{ scale: scaleAnim.value }],
  }));

  return (
    <Box flex={1} backgroundColor="background" justifyContent="center" alignItems="center">
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" />

      <Animated.View
        style={[
          {
            alignItems: "center",
          },
          animatedStyle,
        ]}
      >
        <Text
          variant="header"
          color="foreground"
          style={{
            fontSize: 72,
            lineHeight: 80,
            textTransform: "lowercase",
            letterSpacing: -2,
          }}
        >
          {"tokio"}
          <Text color="primary" style={{ fontSize: 80, lineHeight: 80 }}>
            {"."}
          </Text>
        </Text>

        <Box marginTop="l" backgroundColor="secondary" paddingHorizontal="m" paddingVertical="xs">
          <Text
            variant="buttonLabel"
            color="secondaryForeground"
            style={{
              textTransform: "lowercase",
              fontSize: 14,
              letterSpacing: 0.5,
            }}
          >
            Your style, discovered.
          </Text>
        </Box>
      </Animated.View>

      <Box position="absolute" bottom={40}>
        <Box width={40} height={4} backgroundColor="primary" />
      </Box>
    </Box>
  );
}
