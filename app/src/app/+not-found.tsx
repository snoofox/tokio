import { router, Stack } from "expo-router";
import React from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";

import { Button } from "@/components/ui/button";
import { Box, Text } from "@/components/ui/primitives";
import PageNotFoundSvg from "@/assets/svg/undraw_page-not-found_6wni.svg";

export default function NotFoundScreen() {
  const theme = useTheme<Theme>();

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "bottom", "left", "right"]}
    >
      <Stack.Screen options={{ title: "Oops!", headerShown: false }} />
      <Box
        flex={1}
        alignItems="center"
        justifyContent="center"
        padding="xl"
        backgroundColor="background"
      >
        <Box alignItems="center" marginBottom="xl">
          <PageNotFoundSvg width={280} height={200} style={{ marginBottom: 24 }} />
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
          We couldn&apos;t find the page you&apos;re looking for. It might have been moved or
          deleted.
        </Text>

        <Button label="Back to Home" onPress={() => router.replace("/")} block />
      </Box>
    </SafeAreaView>
  );
}
