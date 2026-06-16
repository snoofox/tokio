import React, { useState, useRef } from "react";
import { Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, Redirect } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Theme } from "@/theme";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useAuth, User } from "@/ctx/auth";
import { DesktopContainer } from "@/components/ui/container";
import { isAxiosError } from "axios";
import http from "@/libs/http";

import { logoutEmitter } from "@/utils/logout";

export default function VerifyScreen() {
  const { user, authenticate } = useAuth();
  const theme = useTheme<Theme>();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const queryClient = useQueryClient();

  const {
    mutate: handleRefreshStatus,
    isPending: isManualRefreshing,
    data: jokeText,
  } = useMutation({
    mutationFn: async () => {
      const res = await queryClient.fetchQuery<User>({ queryKey: ["/auth/me"], staleTime: 0 });
      if (!res?.Verified) {
        const jokes = [
          "No you haven't! 🤥",
          "Liar liar pants on fire 🔥",
          "I can see right through you!",
          "Are you sure about that? 🤔",
          "Stop capping 🧢",
        ];
        return jokes[Math.floor(Math.random() * jokes.length)];
      }
      return null;
    },
  });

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

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const {
    mutate: send,
    isPending: sending,
    isSuccess: sent,
    error: sendErr,
  } = useMutation({
    mutationFn: async () => {
      try {
        return await http.post("/auth/verify-email");
      } catch (err) {
        const msg = isAxiosError(err)
          ? (err.response?.data?.error ?? err.message ?? "Failed to send verification email")
          : "Failed to send verification email";
        throw new Error(msg, { cause: err });
      }
    },
    onSuccess: () => startCooldown(60),
    onError: (err: Error & { response?: { status?: number; data?: { retry_after?: number } } }) => {
      if (err.response?.status === 429 && err.response.data?.retry_after) {
        startCooldown(err.response.data.retry_after);
      }
    },
  });

  const {
    data: confirmed,
    isFetching: confirming,
    error: confirmErr,
    refetch: refetchConfirm,
  } = useQuery({
    queryKey: ["confirmEmail", token],
    queryFn: async () => {
      try {
        const res = await http.post("/auth/verify-email/confirm", { token }, { skipAuth: true });
        if (res.data?.access) {
          authenticate(res.data);
        }
        return res.data;
      } catch (err) {
        const msg = isAxiosError(err)
          ? (err.response?.data?.error ??
            err.message ??
            "Verification failed. The link may have expired.")
          : "Verification failed. The link may have expired.";
        throw new Error(msg, { cause: err });
      }
    },
    enabled: !!token && !user?.Verified,
    retry: false,
  });

  if (confirmed || user?.Verified) {
    if (user) {
      return <Redirect href="/(tabs)/home" />;
    }

    return (
      <Box flex={1} backgroundColor="background">
        <SafeAreaView style={{ flex: 1 }}>
          <DesktopContainer maxWidth={480}>
            <Box flex={1} paddingHorizontal="xl" justifyContent="center" alignItems="center">
              <Box
                width={80}
                height={80}
                borderRadius="full"
                alignItems="center"
                justifyContent="center"
                marginBottom="l"
                style={{ backgroundColor: `${theme.colors.primary}15` }}
              >
                <MaterialIcons name="check-circle" size={40} color={theme.colors.green} />
              </Box>
              <Text variant="header" fontSize={24} marginBottom="s" textAlign="center">
                Email Verified!
              </Text>
              <Text
                variant="body"
                color="mutedForeground"
                lineHeight={22}
                textAlign="center"
                marginBottom="xl"
              >
                Your email has been successfully verified.{" "}
                {Platform.OS === "web"
                  ? "Please return to your original device to continue."
                  : "You can now log in or continue to use the app."}
              </Text>
              {Platform.OS !== "web" && (
                <Button
                  label="Log In"
                  variant="primary"
                  block
                  onPress={() => {
                    logoutEmitter.emit();
                  }}
                />
              )}
            </Box>
          </DesktopContainer>
        </SafeAreaView>
      </Box>
    );
  }

  if (!user && !token) {
    return <Redirect href="/login" />;
  }

  if (!user && token) {
    return (
      <Box flex={1} backgroundColor="background">
        <SafeAreaView style={{ flex: 1 }}>
          <DesktopContainer maxWidth={480}>
            <Box flex={1} paddingHorizontal="xl" justifyContent="center" alignItems="center">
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
              <Text variant="header" fontSize={24} marginBottom="s" textAlign="center">
                Verifying your email...
              </Text>
              <Text variant="body" color="mutedForeground" lineHeight={22} textAlign="center">
                Please wait. Once verified, you can go back to your original device and tap
                &quot;I&apos;ve already verified&quot;.
              </Text>
              {confirmErr && (
                <Box
                  backgroundColor="accent"
                  borderRadius="m"
                  padding="m"
                  marginTop="l"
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
                    {confirmErr.message}
                  </Text>
                  <Button
                    label="Retry"
                    variant="outline"
                    onPress={() => refetchConfirm()}
                    isLoading={confirming}
                    style={{
                      paddingVertical: 4,
                      paddingHorizontal: 12,
                      borderRadius: 4,
                      marginLeft: 8,
                    }}
                  />
                </Box>
              )}
            </Box>
          </DesktopContainer>
        </SafeAreaView>
      </Box>
    );
  }

  return (
    <Box flex={1} backgroundColor="background">
      <SafeAreaView style={{ flex: 1 }}>
        <DesktopContainer maxWidth={480}>
          <Box flex={1} paddingHorizontal="xl">
            <Box paddingTop="xl" />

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
                . Click the link to verify your email and access your account.
              </Text>

              {sent && (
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

              {sendErr && (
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
                    {sendErr.message}
                  </Text>
                </Box>
              )}

              {confirmErr && (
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
                    {confirmErr.message}
                  </Text>
                  <Button
                    label="Retry"
                    variant="outline"
                    onPress={() => refetchConfirm()}
                    isLoading={confirming}
                    style={{
                      paddingVertical: 4,
                      paddingHorizontal: 12,
                      borderRadius: 4,
                      marginLeft: 8,
                    }}
                  />
                </Box>
              )}

              <Button
                label={
                  confirming
                    ? "Verifying..."
                    : cooldown > 0
                      ? `Resend in ${cooldown}sec`
                      : sent
                        ? "Resend Email"
                        : sending
                          ? "Sending..."
                          : "Send Verification Email"
                }
                variant="primary"
                block
                disabled={cooldown > 0 || sending || confirming}
                onPress={() => send()}
              />

              {cooldown > 0 && (
                <Text variant="caption" color="mutedForeground" textAlign="center" marginTop="m">
                  You can request another email in {cooldown} second{cooldown !== 1 ? "s" : ""}
                </Text>
              )}

              <Box marginTop="m">
                <Button
                  label={
                    isManualRefreshing
                      ? "Checking status..."
                      : jokeText
                        ? jokeText
                        : "I've already verified"
                  }
                  variant="ghost"
                  block
                  disabled={confirming || isManualRefreshing}
                  onPress={handleRefreshStatus}
                />
              </Box>
            </Box>

            <Box paddingBottom="xl" alignItems="center">
              <Text
                variant="caption"
                color="mutedForeground"
                textAlign="center"
                lineHeight={18}
                marginBottom="l"
              >
                Didn&apos;t receive the email? Check your spam folder or wait a moment to resend.
              </Text>
              <Button
                label="Use a different account"
                variant="link"
                onPress={() => logoutEmitter.emit()}
              />
            </Box>
          </Box>
        </DesktopContainer>
      </SafeAreaView>
    </Box>
  );
}
