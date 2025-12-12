import { Stack } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Theme } from "@/theme";

export default function AppLayout() {
  const theme = useTheme<Theme>();

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="product/[id]"
        options={{
          headerShown: true,
          headerTitle: "",
          headerLeft: () => (
            <TouchableOpacity onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/home");
              }
            }}>
              <Ionicons
                name="arrow-back"
                size={24}
                color={theme.colors.foreground}
                style={{ marginLeft: 16 }}
              />
            </TouchableOpacity>
          ),
          headerStyle: {
            backgroundColor: theme.colors.card,
          },
          headerShadowVisible: false,
        }}
      />
    </Stack>
  );
}
