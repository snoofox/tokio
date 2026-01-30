import { Stack } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";

export default function AppLayout() {
  const theme = useTheme<Theme>();

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="history"
        options={{
          headerShown: true,
          headerTitle: "Chat History",
          headerStyle: {
            backgroundColor: theme.colors.card,
          },
          headerTintColor: theme.colors.foreground,
          headerShadowVisible: false,
          headerTitleStyle: {
            fontWeight: "800",
          },
        }}
      />
      <Stack.Screen
        name="personal-info"
        options={{
          headerShown: true,
          headerTitle: "Personal Info",
          headerStyle: {
            backgroundColor: theme.colors.card,
          },
          headerTintColor: theme.colors.foreground,
          headerShadowVisible: false,
          headerTitleStyle: {
            fontWeight: "800",
          },
        }}
      />
    </Stack>
  );
}
