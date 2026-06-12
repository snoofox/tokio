import React, { useState, useRef } from "react";
import { TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import {  useLocalSearchParams, Redirect } from "expo-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Theme } from "@/theme";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/ctx/auth";
import { DesktopContainer } from "@/components/ui/container";
import { isAxiosError } from "axios";
import http from "@/libs/http";

import { logoutEmitter } from "@/utils/logout";

export default function VerifyScreen() {
  const { user, authenticate } = useAuth();
  const theme = useTheme<Theme>();
  const { token } = useLocalSearchParams<{ token?: string }>();

  const [cooldown, setCooldown] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startCooldown = (seconds: number) => {
    setCooldown(seconds);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          timerRef.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const {
    mutate: send,
    isPending,
    isSuccess,
    error,
  } = useMutation({
    mutationFn: () => http.post("/auth/verify-email"),
    onSuccess: () => startCooldown(60),
    onError: (err: { response?: { status?: number; data?: { retry_after?: number } } }) => {
      if (err.response?.status === 429 && err.response.data?.retry_after) {
        startCooldown(err.response.data.retry_after);
      }
    },
  });

  const { data: confirmData, isFetching: isConfirming, error: confirmErrorRaw } = useQuery({
    queryKey: ["confirmEmail", token],
    queryFn: async () => {
      const res = await http.post("/auth/verify-email/confirm", { token }, { skipAuth: true });
      if (res.data?.access) {
        authenticate(res.data);
      }
      return res.data;
    },
    enabled: !!token && !user?.Verified,
    retry: false,
  });

  if (confirmData || user?.Verified) {
    return <Redirect href="/(tabs)/home" />;
  }

  if (!user && !token) {
    return <Redirect href="/login" />;
  }

  const sendError = isAxiosError(error)
    ? (error.response?.data?.error ?? error.message ?? "Failed to send verification email")
    : null;

  const confirmError = isAxiosError(confirmErrorRaw)
    ? (confirmErrorRaw.response?.data?.error ?? confirmErrorRaw.message ?? "Failed to verify token")
    : null;

  return (
    <Box flex={1} backgroundColor="background">
      <SafeAreaView style={{ flex: 1 }}>
        <DesktopContainer maxWidth={480}>
          <Box flex={1} paddingHorizontal="xl">
            <Box paddingTop="l" marginBottom="s" flexDirection="row" justifyContent="space-between">
              <TouchableOpacity onPress={() => logoutEmitter.emit()} hitSlop={12}>
                <MaterialIcons name="logout" size={24} color={theme.colors.foreground} />
              </TouchableOpacity>
            </Box>

            <Box flex={1} justifyContent="center">
              <Box
                width={80}
                height={80}
                borderRadius="full"
                alignItems="center"
                justifyContent="center"
                marginBottom="l"
                style={{ backgroundColor: `${theme.colors.primary}15` }}
              >
                <MaterialIcons name="mark-email-read" size={40} color={theme.colors.primary} />
              </Box>

              <Text variant="header" fontSize={24} marginBottom="s">
                Verify your email
              </Text>

              <Text variant="body" color="mutedForeground" lineHeight={22} marginBottom="xl">
                We&apos;ll send a verification link to{" "}
                <Text variant="bodyExtraBold" color="foreground">
                  {user?.Email}
                </Text>
                . Click the link to verify your account and unlock all features.
              </Text>

              {isSuccess && (
                <Box
                  backgroundColor="accent"
                  borderRadius="m"
                  padding="m"
                  marginBottom="l"
                  flexDirection="row"
                  alignItems="center"
                >
                  <MaterialIcons
                    name="check-circle"
                    size={20}
                    color={theme.colors.green}
                    style={{ marginRight: 12 }}
                  />
                  <Box flex={1}>
                    <Text variant="bodySemiBold" fontSize={14}>
                      Verification email sent
                    </Text>
                    <Text variant="caption" color="mutedForeground" marginTop="xs">
                      Check your inbox and spam folder
                    </Text>
                  </Box>
                </Box>
              )}

              {sendError && (
                <Box
                  backgroundColor="accent"
                  borderRadius="m"
                  padding="m"
                  marginBottom="l"
                  flexDirection="row"
                  alignItems="center"
                  style={{ borderWidth: 1, borderColor: theme.colors.destructive + "30" }}
                >
                  <MaterialIcons
                    name="error-outline"
                    size={20}
                    color={theme.colors.destructive}
                    style={{ marginRight: 12 }}
                  />
                  <Text variant="body" fontSize={14} flex={1}>
                    {sendError}
                  </Text>
                </Box>
              )}

              {confirmError && (
                <Box
                  backgroundColor="accent"
                  borderRadius="m"
                  padding="m"
                  marginBottom="l"
                  flexDirection="row"
                  alignItems="center"
                  style={{ borderWidth: 1, borderColor: theme.colors.destructive + "30" }}
                >
                  <MaterialIcons
                    name="error-outline"
                    size={20}
                    color={theme.colors.destructive}
                    style={{ marginRight: 12 }}
                  />
                  <Text variant="body" fontSize={14} flex={1}>
                    {confirmError}
                  </Text>
                </Box>
              )}

              <Button
                label={
                  isConfirming
                    ? "Verifying..."
                    : cooldown > 0
                      ? `Resend in ${cooldown}s`
                      : isSuccess
                        ? "Resend Email"
                        : isPending
                          ? "Sending..."
                          : "Send Verification Email"
                }
                variant="primary"
                block
                disabled={cooldown > 0 || isPending || isConfirming}
                onPress={() => send()}
              />

              {cooldown > 0 && (
                <Text variant="caption" color="mutedForeground" textAlign="center" marginTop="m">
                  You can request another email in {cooldown} second{cooldown !== 1 ? "s" : ""}
                </Text>
              )}
            </Box>

            <Box paddingBottom="xl">
              <Text variant="caption" color="mutedForeground" textAlign="center" lineHeight={18}>
                Didn&apos;t receive the email? Check your spam folder or wait for the cooldown to
                resend.
              </Text>
            </Box>
          </Box>
        </DesktopContainer>
      </SafeAreaView>
    </Box>
  );
}
