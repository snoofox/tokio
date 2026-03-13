import { Stack } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { ScreenHeader } from "@/components/screen-header";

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
      <Stack.Screen
        name="history"
        options={{
          headerShown: true,
          header: () => <ScreenHeader showBackButton />,
        }}
      />
      <Stack.Screen
        name="personal-info"
        options={{
          headerShown: true,
          header: () => <ScreenHeader showBackButton />,
        }}
      />
      <Stack.Screen
        name="try-on"
        options={{
          headerShown: false,
        }}
      />
    </Stack>
  );
}
