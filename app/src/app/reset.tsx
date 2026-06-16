import React, { useState } from "react";
import { Platform, ScrollView, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTheme } from "@shopify/restyle";
import { useMutation } from "@tanstack/react-query";
import { AxiosError, isAxiosError } from "axios";
import { router, useLocalSearchParams } from "expo-router";
import { toast } from "@/libs/toast";
import { Theme } from "@/theme";
import http from "@/libs/http";
import { z } from "zod";

const resetPasswordSchema = z.object({
  otp: z.string().length(6, "Code must be exactly 6 digits"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type ResetPasswordError =
  | { type: "validation"; fields: Record<string, string[]> }
  | { type: "server"; message: string }
  | { type: "network" };

export default function ResetPassword() {
  const theme = useTheme<Theme>();
  const params = useLocalSearchParams<{ email: string }>();
  const email = params.email || "";

  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [secureTextEntry, setSecureTextEntry] = useState(true);

  const { mutate, isPending, error } = useMutation<void, ResetPasswordError>({
    mutationFn: async () => {
      const result = resetPasswordSchema.safeParse({ otp, password });
      if (!result.success) {
        throw {
          type: "validation",
          fields: z.flattenError(result.error).fieldErrors,
        } satisfies ResetPasswordError;
      }

      try {
        await http.post(
          "/auth/reset-password",
          { email, otp, password },
          {
            skipAuth: true,
          },
        );
      } catch (err: unknown) {
        if (isAxiosError(err) && !err.response) {
          throw { type: "network" } satisfies ResetPasswordError;
        }

        const axiosErr = err as AxiosError<{ error: string }>;
        const msg = axiosErr.response?.data?.error || "Something went wrong";
        throw { type: "server", message: msg } satisfies ResetPasswordError;
      }
    },
    onSuccess: () => {
      toast.success("Password reset successfully!");
      router.replace("/login");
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
                  Reset Password
                </Text>
                <Text variant="body" color="mutedForeground">
                  Enter the 6-digit code we sent to {email}, then choose a new password.
                </Text>
              </Box>

              <Box>
                <Input
                  label="Verification Code"
                  value={otp}
                  onChangeText={(text) => setOtp(text)}
                  placeholder="123456"
                  keyboardType="number-pad"
                  autoCapitalize="none"
                  marginBottom="m"
                  returnKeyType="next"
                  textContentType="oneTimeCode"
                  importantForAutofill="yes"
                  error={error?.type === "validation" ? error.fields?.otp : []}
                />

                <Box position="relative">
                  <Input
                    label="New Password"
                    value={password}
                    onChangeText={(text) => setPassword(text)}
                    placeholder="Your new password"
                    secureTextEntry={secureTextEntry}
                    marginBottom="l"
                    returnKeyType="done"
                    onSubmitEditing={() => mutate()}
                    textContentType="newPassword"
                    importantForAutofill="yes"
                    error={error?.type === "validation" ? error.fields?.password : []}
                  />
                  <Pressable
                    onPress={() => {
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
                    <Text variant="captionSemiBold">{secureTextEntry ? "Show" : "Hide"}</Text>
                  </Pressable>
                </Box>

                {error?.type === "server" && (
                  <Box marginBottom="m">
                    <Text variant="caption" color="destructive" textAlign="center">
                      {error?.message}
                    </Text>
                  </Box>
                )}

                <Button
                  label="Reset Password"
                  onPress={mutate}
                  isLoading={isPending}
                  block
                  variant="primary"
                />

                <Box marginTop="xl" flexDirection="row" justifyContent="center" alignItems="center">
                  <Button
                    label="Back to Login"
                    variant="link"
                    onPress={() => router.replace("/login")}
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
