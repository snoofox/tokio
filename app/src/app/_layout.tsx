import { ReactNode } from "react";
import { AppState, AppStateStatus } from "react-native";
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
import { useRegions } from "@/hooks/use-regions";
import { useNotifications } from "@/hooks/use-notifications";
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
  onlineManager,
} from "@tanstack/react-query";
import { KeyboardProvider } from "react-native-keyboard-controller";
import NetInfo from "@react-native-community/netinfo";

import "@/styles/global.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      refetchOnWindowFocus: false,
      queryFn: async ({ queryKey }) => {
        const url = queryKey[0] as string;
        const response = await http.get(url);
        return response.data;
      },
    },
  },
});

onlineManager.setEventListener((setOnline) => {
  return NetInfo.addEventListener((state) => {
    setOnline(!!state.isConnected);
  });
});

function onAppStateChange(status: AppStateStatus) {
  if (Platform.OS !== "web") {
    focusManager.setFocused(status === "active");
  }
}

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

  useEffect(() => {
    const subscription = AppState.addEventListener("change", onAppStateChange);
    return () => subscription.remove();
  }, []);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <AuthProvider>
          <ThemeProvider>
            <ThemedApp fontsLoaded={fontsLoaded} />
          </ThemeProvider>
        </AuthProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}

import { StatusBar } from "expo-status-bar";
import * as NavigationBar from "expo-navigation-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { Platform } from "react-native";

function ThemedApp({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { theme } = useTheme();

  useEffect(() => {
    if (Platform.OS === "web" && "serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("/firebase-sw.js")
          .then((registration) => {
            console.log("Service Worker registered with scope:", registration.scope);
          })
          .catch((error) => {
            console.error("Service Worker registration failed:", error);
          });
      });
    }

    if (Platform.OS === "android") {
      SystemUI.setBackgroundColorAsync(theme === "dark" ? "#0A0A0A" : "#FAFAFA");

      NavigationBar.setPositionAsync("absolute");
      NavigationBar.setBackgroundColorAsync("transparent");
      NavigationBar.setButtonStyleAsync(theme === "dark" ? "light" : "dark");
    }
  }, [theme]);

  return (
    <RestyleThemeProvider theme={theme === "dark" ? darkTheme : lightTheme}>
      <StatusBar style={theme === "dark" ? "light" : "dark"} translucent />
      <SplashScreenController fontsLoaded={fontsLoaded} />
      <RootQueryProvider>
        <RootNavigator />
      </RootQueryProvider>
    </RestyleThemeProvider>
  );
}

function RootQueryProvider({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

function RootNavigator() {
  const { user } = useAuth();
  const ref = useNavigationContainerRef();
  useRegions();
  useNotifications();

  if (user === undefined) {
    return null;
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
