import React, { useEffect } from "react";
import { Button } from "@/components/ui/button";
import * as WebBrowser from "expo-web-browser";
import * as Google from "expo-auth-session/providers/google";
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

  return (
    <Button
      label="Continue with Google"
      onPress={() => promptAsync()}
      disabled={!request}
      isLoading={isLoading}
      block
      variant="outline"
      leftIcon={<AntDesign name="google" size={20} color={theme.colors.foreground} />}
    />
  );
}
