import React, { useState } from "react";
import { Platform, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTheme } from "@shopify/restyle";
import { useMutation } from "@tanstack/react-query";
import { AxiosError, isAxiosError } from "axios";
import { router } from "expo-router";
import { toast } from "@/libs/toast";
import { Theme } from "@/theme";
import http from "@/libs/http";
import { z } from "zod";

const forgotPasswordSchema = z.object({
  email: z.email("Invalid email address"),
});

type ForgotPasswordError =
  | { type: "validation"; fields: Record<string, string[]> }
  | { type: "server"; message: string }
  | { type: "network" };

export default function ForgotPassword() {
  const theme = useTheme<Theme>();
  const [email, setEmail] = useState("");

  const { mutate, isPending, error } = useMutation<void, ForgotPasswordError>({
    mutationFn: async () => {
      const result = forgotPasswordSchema.safeParse({ email });
      if (!result.success) {
        throw {
          type: "validation",
          fields: z.flattenError(result.error).fieldErrors,
        } satisfies ForgotPasswordError;
      }

      try {
        await http.post("/auth/forgot-password", result.data, {
          skipAuth: true,
        });
      } catch (err: unknown) {
        if (isAxiosError(err) && !err.response) {
          throw { type: "network" } satisfies ForgotPasswordError;
        }

        const axiosErr = err as AxiosError<{ error: string }>;
        const msg = axiosErr.response?.data?.error || "Something went wrong";
        throw { type: "server", message: msg } satisfies ForgotPasswordError;
      }
    },
    onSuccess: () => {
      toast.success("Reset code sent! Check your email.");
      router.push({ pathname: "/reset", params: { email } });
    },
    onError: (err) => {
      if (err.type === "network") {
        toast.error("No internet connection. Please try again.");
      } else if (err.type === "server" && err.message) {
        toast.error(err.message);
      }
    },
  });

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
                  Forgot Password
                </Text>
                <Text variant="body" color="mutedForeground">
                  Enter your email address and we&apos;ll send you a reset code.
                </Text>
              </Box>

              <Box>
                <Input
                  label="Email"
                  value={email}
                  onChangeText={(text) => setEmail(text)}
                  placeholder="hello@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  marginBottom="l"
                  returnKeyType="done"
                  onSubmitEditing={() => mutate()}
                  textContentType="emailAddress"
                  importantForAutofill="yes"
                  error={error?.type === "validation" ? error.fields?.email : []}
                />

                {error?.type === "server" && (
                  <Box marginBottom="m">
                    <Text variant="caption" color="destructive" textAlign="center">
                      {error?.message}
                    </Text>
                  </Box>
                )}

                <Button
                  label="Send Reset Code"
                  onPress={mutate}
                  isLoading={isPending}
                  block
                  variant="primary"
                />

                <Box marginTop="xl" flexDirection="row" justifyContent="center" alignItems="center">
                  <Text variant="body" color="mutedForeground">
                    Remember your password?{" "}
                  </Text>
                  <Button
                    label="Sign In"
                    variant="link"
                    onPress={() => router.back()}
                    paddingHorizontal="none"
                    paddingVertical="none"
                  />
                </Box>
              </Box>
            </Box>
          </ScrollView>
        </KeyboardAvoidingView>
      </Box>
    </SafeAreaView>
  );
}
