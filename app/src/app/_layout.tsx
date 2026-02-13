import { useEffect } from "react";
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
import { ThemeProvider as RestyleThemeProvider } from "@shopify/restyle";
import lightTheme, { darkTheme } from "@/theme";
import { ThemeProvider, useTheme } from "@/ctx/theme";
import { useNavigationContainerRef } from "expo-router";
import { isRunningInExpoGo } from "expo";
import * as Sentry from "@sentry/react-native";
import { useRegions } from "@/hooks/use-regions";

import "@/styles/global.css";

import { SWRConfig } from "swr";
import { ReactNode } from "react";

const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: !isRunningInExpoGo(),
});

Sentry.init({
  dsn: "https://e96f6ac5c7d02e2d97516a0dd698ca3e@o4510861323796480.ingest.us.sentry.io/4510861333495808",
  tracesSampleRate: 1.0,
  integrations: [navigationIntegration],
  enableNativeFramesTracking: !isRunningInExpoGo(),
});

export default function Layout() {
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
        <ThemeProvider>
          <ThemedApp fontsLoaded={fontsLoaded} />
        </ThemeProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function ThemedApp({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { theme } = useTheme();

  return (
    <RestyleThemeProvider theme={theme === "dark" ? darkTheme : lightTheme}>
      <SplashScreenController fontsLoaded={fontsLoaded} />
      <RootSWR>
        <RootNavigator />
      </RootSWR>
    </RestyleThemeProvider>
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
  const ref = useNavigationContainerRef();
  useRegions(); // Pre-fetch regions

  useEffect(() => {
    if (ref) {
      navigationIntegration.registerNavigationContainer(ref);
    }
  }, [ref]);

  if (user === undefined) {
    return null; // Auth still loading
  }

  return (
    <Stack ref={ref}>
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
