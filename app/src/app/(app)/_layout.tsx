import { Stack } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { Box, Text } from "@/components/ui/primitives";
import { useWindowDimensions, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";

export default function AppLayout() {
  const theme = useTheme<Theme>();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerStyle: {
          backgroundColor: theme.colors.card,
          borderBottomWidth: 2,
          borderBottomColor: theme.colors.border,
        },
        headerTintColor: theme.colors.foreground,
        headerShadowVisible: false,
        headerTitleStyle: {
          fontFamily: "Poppins_900Black",
          fontSize: 28,
          letterSpacing: -1,
        },
        headerTitleAlign: "left",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="history"
        options={{
          headerShown: true,
          headerTitle: "History",
        }}
      />
      <Stack.Screen
        name="personal-info"
        options={{
          headerShown: true,
          headerTitle: "Profile",
        }}
      />
    </Stack>
  );
}
