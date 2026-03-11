import React, { useState } from "react";
import { Platform, ScrollView, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { router } from "expo-router";
import { z } from "zod";
import * as Haptics from "expo-haptics";
import { useAuth } from "@/ctx/auth";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Theme } from "@/theme";
import { useTheme } from "@shopify/restyle";

const loginSchema = z.object({
  email: z.email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export default function Login() {
  const { login } = useAuth();
  const theme = useTheme<Theme>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secureTextEntry, setSecureTextEntry] = useState(true);

  const onLogin = async () => {
    setError(null);

    const result = loginSchema.safeParse({ email, password });

    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }

    setLoading(true);

    const resp = await login({ email, password });
    if (!resp.ok) {
      setError(resp.error || "Something went wrong");
      setLoading(false);
      return;
    }

    setLoading(false);
    router.replace("/(tabs)/home");
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "bottom", "left", "right"]}
    >
      <Box flex={1} backgroundColor="background">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "padding"}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}
            showsVerticalScrollIndicator={false}
          >
            <Box
              width="100%"
              maxWidth={450}
              alignSelf="center"
              paddingHorizontal="l"
              paddingVertical="xl"
            >
              <Box marginBottom="xl" padding="l">
                <Text variant="header" marginBottom="s">
                  Welcome back
                </Text>
                <Text variant="body" color="mutedForeground">
                  Please enter your details to sign in.
                </Text>
              </Box>

              <Box>
                <Input
                  label="Email"
                  value={email}
                  onChangeText={(text) => {
                    setError(null);
                    setEmail(text);
                  }}
                  placeholder="hello@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  marginBottom="m"
                  returnKeyType="next"
                  textContentType="emailAddress"
                  importantForAutofill="yes"
                />

                <Box position="relative">
                  <Input
                    label="Password"
                    value={password}
                    onChangeText={(text) => {
                      setError(null);
                      setPassword(text);
                    }}
                    placeholder="Your password"
                    secureTextEntry={secureTextEntry}
                    marginBottom="l"
                    returnKeyType="done"
                    onSubmitEditing={onLogin}
                    textContentType="password"
                    importantForAutofill="yes"
                  />
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSecureTextEntry(!secureTextEntry);
                    }}
                    style={{
                      position: "absolute",
                      right: 0,
                      top: 0,
                      padding: 8,
                      zIndex: 1,
                    }}
                  >
                    <Text variant="caption" fontWeight="600">
                      {secureTextEntry ? "Show" : "Hide"}
                    </Text>
                  </Pressable>
                </Box>

                {error && (
                  <Box marginBottom="m">
                    <Text variant="caption" color="destructive" textAlign="center">
                      {error}
                    </Text>
                  </Box>
                )}

                <Button
                  label="Sign In"
                  onPress={onLogin}
                  isLoading={loading}
                  block
                  variant="primary"
                  marginBottom="m"
                />
              </Box>

              <Box marginTop="xxl" flexDirection="row" justifyContent="center" alignItems="center">
                <Text variant="body" color="mutedForeground">
                  Don&apos;t have an account?{" "}
                </Text>
                <Button
                  label="Sign Up"
                  variant="link"
                  onPress={() => router.push("/register")}
                  paddingHorizontal="none"
                  paddingVertical="none"
                />
              </Box>
            </Box>
          </ScrollView>
        </KeyboardAvoidingView>
      </Box>
    </SafeAreaView>
  );
}
