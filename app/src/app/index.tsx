import { router, Stack } from "expo-router";
import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import { Box, Text } from "@/components/ui/primitives";
import { useAuth } from "@/ctx/auth";
import { StatusBar } from "expo-status-bar";

export default function Index() {
  const { user } = useAuth();
  
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
        easing: Easing.out(Easing.cubic),
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      if (user === null) {
        router.replace("/login");
      } else if (user !== undefined) {
        router.replace("/(tabs)/home");
      }
    }, 2500);

    return () => clearTimeout(timer);
  }, [user, fadeAnim, scaleAnim]);

  return (
    <Box
      flex={1}
      backgroundColor="black"
      justifyContent="center"
      alignItems="center"
    >
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" />

      <Animated.View
        style={{
          opacity: fadeAnim,
          transform: [{ scale: scaleAnim }],
          alignItems: "center",
        }}
      >
        <Text
          variant="header"
          color="white"
          style={{ 
            fontSize: 72, 
            lineHeight: 80, 
            textTransform: "lowercase",
            letterSpacing: -2,
          }}
        >
          tokio
          <Text color="primary">.</Text>
        </Text>

        <Box
          marginTop="l"
          backgroundColor="secondary"
          paddingHorizontal="m"
          paddingVertical="xs"
        >
          <Text 
            variant="buttonLabel" 
            color="black" 
            style={{ 
              textTransform: 'lowercase', 
              fontSize: 14, 
              letterSpacing: 0.5 
            }}
          >
            your style discovered
          </Text>
        </Box>
      </Animated.View>

      <Box position="absolute" bottom={40}>
         <Box width={40} height={4} backgroundColor="primary" />
      </Box>
    </Box>
  );
}
