import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { AuthProvider, useAuth } from "@/ctx/auth";
import SplashScreenController from "./splash";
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
  const { getAccess } = useAuth();
  return (
    <SWRConfig
      value={{
        fetcher: async (resource: string) => {
          const access = await getAccess();
          return fetch(resource, {
            headers: { Authorization: `Bearer ${access}` },
          }).then(async (res) => {
            if (!res.ok) {
              const errBody = await res.json();
              throw new Error(
                errBody.message ?? errBody.error ?? JSON.stringify(errBody),
              );
            }
            return res.json();
          });
        },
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
