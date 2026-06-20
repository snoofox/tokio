import { Stack, Redirect } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { useAuth } from "@/ctx/auth";

export default function AppLayout() {
  const theme = useTheme<Theme>();
  const { user } = useAuth();

  if (user && user.Verified === false) {
    return <Redirect href="/verify" />;
  }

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
      <Stack.Screen name="product/[id]/history" options={{ headerShown: false }} />
      <Stack.Screen name="product/[id]/try-on" options={{ headerShown: false }} />
      <Stack.Screen name="product/[id]/similar" options={{ headerShown: false }} />
      <Stack.Screen name="spotlight/wardrobe" options={{ headerShown: false }} />
      <Stack.Screen name="spotlight/history" options={{ headerShown: false }} />
      <Stack.Screen name="profile/personal" options={{ headerShown: false }} />
    </Stack>
  );
}
