import { useEffect } from "react";
import { SplashScreen } from "expo-router";
import { useAuth } from "@/ctx/auth";

SplashScreen.preventAutoHideAsync();

export default function SplashScreenController({
  fontsLoaded,
}: {
  fontsLoaded: boolean;
}) {
  const { user } = useAuth();

  useEffect(() => {
    if (user !== undefined && fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [user, fontsLoaded]);

  return null;
}
