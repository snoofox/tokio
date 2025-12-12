import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { AuthProvider, useAuth } from "@/ctx/auth";
import SplashScreenController from "./splash";
import http from "@/utils/http";
import {
  Poppins_100Thin,
  Poppins_200ExtraLight,
  Poppins_300Light,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_800ExtraBold,
  Poppins_900Black,
} from "@expo-google-fonts/poppins";
import { ThemeProvider } from "@shopify/restyle";
import { useColorScheme } from "react-native";
import theme, { darkTheme } from "@/theme";
import { SWRConfig } from "swr";
import { ReactNode } from "react";

export default function Layout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded] = useFonts({
    Poppins_100Thin,
    Poppins_200ExtraLight,
    Poppins_300Light,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_800ExtraBold,
    Poppins_900Black,
  });
  if (!fontsLoaded) {
    return null;
  }
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ThemeProvider theme={colorScheme === "dark" ? darkTheme : theme}>
          <SplashScreenController fontsLoaded={fontsLoaded} />
          <RootSWR>
            <RootNavigator />
          </RootSWR>
        </ThemeProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function RootSWR({ children }: { children: ReactNode }) {
  return (
    <SWRConfig
      value={{
        fetcher: async (url: string) => {
          const response = await http.get(url);
          return response.data;
        },
        revalidateOnFocus: false,
        revalidateOnReconnect: false,
        refreshInterval: 0,
      }}
    >
      {children}
    </SWRConfig>
  );
}

function RootNavigator() {
  const { user } = useAuth();

  if (user === undefined) {
    return null; // Auth still loading
  }

  return (
    <Stack>
      <Stack.Protected guard={user !== null}>
        <Stack.Screen name="(app)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={user === null}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="register" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
