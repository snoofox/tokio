import { router, Stack } from "expo-router";
import React from "react";
import { Image } from "react-native";

import { Button } from "@/components/ui/button";
import { Box, Text } from "@/components/ui/primitives";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Oops!", headerShown: false }} />
      <Box
        flex={1}
        alignItems="center"
        justifyContent="center"
        padding="xl"
        backgroundColor="background"
      >
        <Box alignItems="center" marginBottom="xl">
          <Image
            source={require("@/assets/svg/undraw_page-not-found_6wni.svg")}
            style={{
              width: 280,
              height: 200,
              marginBottom: 24,
            }}
            resizeMode="contain"
          />
        </Box>

        <Text variant="header" textAlign="center" marginBottom="s">
          Page Not Found
        </Text>

        <Text
          variant="body"
          color="mutedForeground"
          textAlign="center"
          lineHeight={24}
          marginBottom="xxl"
        >
          We couldn't find the page you're looking for. It might have been moved
          or deleted.
        </Text>

        <Button
          label="Back to Home"
          onPress={() => router.replace("/")}
          block
        />
      </Box>
    </>
  );
}
