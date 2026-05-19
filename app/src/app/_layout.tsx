import { useEffect } from "react";
import { AppState, AppStateStatus, Platform } from "react-native";
import { Stack, useNavigationContainerRef } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { AuthProvider, useAuth } from "@/ctx/auth";
import SplashScreenController from "./splash";
import { AlertRoot } from "@/components/ui/alert";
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
import { useNotifications } from "@/hooks/use-notifications";
import { QueryClientProvider, focusManager, onlineManager } from "@tanstack/react-query";
import { KeyboardProvider } from "react-native-keyboard-controller";
import NetInfo from "@react-native-community/netinfo";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import * as NavigationBar from "expo-navigation-bar";
import * as SystemUI from "expo-system-ui";
import { queryClient } from "@/utils/query";
import { Toaster } from "@/lib/toast";

import "@/styles/global.css";

onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => setOnline(!!state.isConnected)),
);

function onAppStateChange(status: AppStateStatus) {
  if (Platform.OS !== "web") focusManager.setFocused(status === "active");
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
    const sub = AppState.addEventListener("change", onAppStateChange);
    return () => sub.remove();
  }, []);

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <GestureHandlerRootView>
          <AuthProvider>
            <ThemeProvider>
              <QueryClientProvider client={queryClient}>
                <AppShell fontsLoaded={fontsLoaded} />
              </QueryClientProvider>
            </ThemeProvider>
          </AuthProvider>
        </GestureHandlerRootView>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}

function AppShell({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const ref = useNavigationContainerRef();
  useNotifications();

  useEffect(() => {
    if (Platform.OS === "web" && "serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("/firebase-sw.js")
          .then((r) => console.log("SW registered:", r.scope))
          .catch((e) => console.error("SW registration failed:", e));
      });
    }

    if (Platform.OS === "android") {
      SystemUI.setBackgroundColorAsync(theme === "dark" ? "#0A0A0A" : "#FAFAFA");
      NavigationBar.setPositionAsync("absolute");
      NavigationBar.setBackgroundColorAsync("transparent");
      NavigationBar.setButtonStyleAsync(theme === "dark" ? "light" : "dark");
    }
  }, [theme]);

  if (user === undefined) return null;

  return (
    <RestyleThemeProvider theme={theme === "dark" ? darkTheme : lightTheme}>
      <StatusBar style={theme === "dark" ? "light" : "dark"} translucent />
      <SplashScreenController fontsLoaded={fontsLoaded} />
      <Stack ref={ref}>
        <Stack.Protected guard={user !== null}>
          <Stack.Screen name="(app)" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={user === null}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="register" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
      <Toaster />
      <AlertRoot />
    </RestyleThemeProvider>
  );
}
