import React, { useEffect } from "react";
import { Platform } from "react-native";
import { Button } from "@/components/ui/button";
import * as WebBrowser from "expo-web-browser";
import * as Google from "expo-auth-session/providers/google";
import { GoogleSignin, isErrorWithCode } from "@react-native-google-signin/google-signin";
import { toast } from "@/libs/toast";
import { AntDesign } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { EXPO_CLIENT_ID } from "@/utils/cfg";

WebBrowser.maybeCompleteAuthSession();

export function GoogleButton({
  onSuccess,
  isLoading,
}: {
  onSuccess: (token: string) => void;
  isLoading?: boolean;
}) {
  const theme = useTheme<Theme>();
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: EXPO_CLIENT_ID || "",
  });

  useEffect(() => {
    if (response?.type === "success") {
      const { id_token } = response.params;
      if (id_token) onSuccess(id_token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  const signInNative = async () => {
    try {
      GoogleSignin.configure({ webClientId: EXPO_CLIENT_ID });
      const result = await GoogleSignin.signIn();
      if (result.type === "success" && result.data.idToken) {
        onSuccess(result.data.idToken);
      }
    } catch (err) {
      const detail = isErrorWithCode(err) ? `${err.code}: ${err.message}` : String(err);
      toast.error(`Google sign-in failed — ${detail}`);
    }
  };

  return (
    <Button
      label="Continue with Google"
      onPress={() => (Platform.OS === "web" ? promptAsync() : signInNative())}
      disabled={!request}
      isLoading={isLoading}
      block
      variant="outline"
      leftIcon={<AntDesign name="google" size={20} color={theme.colors.foreground} />}
    />
  );
}
