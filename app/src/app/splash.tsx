import { useEffect } from "react";
import { SplashScreen } from "expo-router";
import { useAuth } from "@/ctx/auth";

SplashScreen.preventAutoHideAsync();

export default function SplashScreenController({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== "loading" && fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [status, fontsLoaded]);

  return null;
}
