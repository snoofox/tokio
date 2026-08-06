import { View } from "react-native";
import { Stack, Redirect } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { useAuth } from "@/ctx/auth";
import { useLayout } from "@/hooks/use-layout";
import { Sidebar } from "@/components/ui/sidebar";

export default function AppLayout() {
  const theme = useTheme<Theme>();
  const { user, isFetchingUser } = useAuth();
  const { isDesktop } = useLayout();

  if (user && user.Verified === false && !isFetchingUser) {
    return <Redirect href="/verify" />;
  }

  return (
    <Stack
      layout={({ children }) =>
        isDesktop ? (
          <View style={{ flex: 1, flexDirection: "row" }}>
            <Sidebar />
            <View style={{ flex: 1 }}>{children}</View>
          </View>
        ) : (
          <>{children}</>
        )
      }
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: theme.colors.card },
        headerTintColor: theme.colors.foreground,
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: "Poppins_900Black", fontSize: 28 },
        headerTitleAlign: "left",
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="product/[id]/index" options={{ headerShown: false }} />
      <Stack.Screen name="product/[id]/history" options={{ headerShown: false }} />
      <Stack.Screen name="product/[id]/try-on" options={{ headerShown: false }} />
      <Stack.Screen name="spotlight/wardrobe" options={{ headerShown: false }} />
      <Stack.Screen name="spotlight/history" options={{ headerShown: false }} />
      <Stack.Screen name="profile/personal" options={{ headerShown: false }} />
      <Stack.Screen name="wallet" options={{ headerShown: false }} />
    </Stack>
  );
}
