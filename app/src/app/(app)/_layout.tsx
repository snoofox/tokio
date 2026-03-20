import { Stack } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";

export default function AppLayout() {
  const theme = useTheme<Theme>();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerStyle: {
          backgroundColor: theme.colors.card,
        },
        headerTintColor: theme.colors.foreground,
        headerShadowVisible: false,
        headerTitleStyle: {
          fontFamily: "Poppins_900Black",
          fontSize: 28,
        },
        headerTitleAlign: "left",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="product/[id]/index" options={{ headerShown: false }} />
      <Stack.Screen name="product/[id]/price-history" options={{ headerShown: false }} />
      <Stack.Screen name="product/[id]/try-on" options={{ headerShown: false }} />
      <Stack.Screen name="spotlight/wardrobe" options={{ headerShown: false }} />
      <Stack.Screen name="spotlight/history" options={{ headerShown: false }} />
      <Stack.Screen name="profile/personal-info" options={{ headerShown: false }} />
      <Stack.Screen name="verify/index" options={{ headerShown: false }} />
    </Stack>
  );
}
