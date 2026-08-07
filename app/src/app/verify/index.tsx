import React, { useState, useRef, useEffect } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, Redirect, router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Theme } from "@/theme";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useAuth, User } from "@/ctx/auth";
import { DesktopContainer } from "@/components/ui/container";
import { toMsg } from "@/libs/error";
import http from "@/libs/http";
import ProcessingSvg from "@/assets/svg/undraw_processing_bto8.svg";

import { logoutEmitter } from "@/utils/logout";

function WorkingOnIt() {
  return (
    <Box flex={1} backgroundColor="background">
      <SafeAreaView style={{ flex: 1 }}>
        <DesktopContainer maxWidth={480}>
          <Box flex={1} justifyContent="center" alignItems="center" testID="verify-working-on-it">
            <ProcessingSvg width={200} height={200} />
            <Text variant="body" color="mutedForeground" marginTop="l">
              Working on it…
            </Text>
          </Box>
        </DesktopContainer>
      </SafeAreaView>
    </Box>
  );
}

export default function VerifyScreen() {
  const { user, isFetchingUser, authenticate } = useAuth();
  const theme = useTheme<Theme>();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const queryClient = useQueryClient();

  const {
    data: confirmed,
    isFetching: confirming,
    error: confirmErr,
    refetch: refetchConfirm,
  } = useQuery({
    queryKey: ["confirmEmail", token],
    queryFn: async () => {
      try {
        const res = await http.post(
          "/auth/verify-email/confirm",
          { token },
          { skipAuthRefresh: true },
        );
        if (res.data?.access) {
          authenticate(res.data);
          await queryClient.invalidateQueries({ queryKey: ["/auth/me"] });
        }
        return res.data;
      } catch (err) {
        throw new Error(toMsg(err, "Verification failed. The link may have expired."), {
          cause: err,
        });
      }
    },
    enabled: !!token && !user?.Verified,
    retry: false,
  });

  useEffect(() => {
    if (user?.Verified || confirmed) {
      router.replace("/(tabs)/home");
    }
  }, [user?.Verified, confirmed]);

  const {
    mutate: handleRefreshStatus,
    isPending: isManualRefreshing,
    data: jokeText,
  } = useMutation({
    mutationFn: async () => {
      const res = await queryClient.fetchQuery<User>({ queryKey: ["/auth/me"], staleTime: 0 });
      if (res?.Verified) {
        queryClient.setQueryData(["/auth/me"], res);
        router.replace("/(tabs)/home");
        return null;
      }
      const jokes = [
        "No you haven't! 🤥",
        "Liar liar pants on fire 🔥",
        "I can see right through you!",
        "Are you sure about that? 🤔",
        "Stop capping 🧢",
      ];
      return jokes[Math.floor(Math.random() * jokes.length)];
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

  const {
    mutateAsync: send,
    isPending: sending,
    isSuccess: sent,
    error: sendErr,
  } = useMutation({
    mutationFn: async () => {
      try {
        return await http.post("/auth/verify-email");
      } catch (err) {
        throw new Error(toMsg(err, "Failed to send verification email"), { cause: err });
      }
    },
    onError: (err: Error) => {
      const cause = err.cause as
        | { response?: { status?: number; data?: { retry_after?: number } } }
        | undefined;
      if (cause?.response?.status === 429 && cause.response.data?.retry_after) {
        startCooldown(cause.response.data.retry_after);
      }
    },
  });

  useEffect(() => {
    if (!token) send().catch(() => {});
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [token, send]);

  const handleResend = async () => {
    try {
      await send();
      startCooldown(60);
    } catch {
      // errors surface via sendErr
    }
  };

  if (confirmed || user?.Verified) {
    if (user) {
      return <WorkingOnIt />;
    }

    if (isFetchingUser) {
      return <WorkingOnIt />;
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
                You&apos;re verified.
              </Text>
              <Text
                variant="body"
                color="mutedForeground"
                lineHeight={22}
                textAlign="center"
                marginBottom="xl"
              >
                Your email is confirmed. You&apos;re all set.
              </Text>
              <Button
                label="Log In"
                variant="primary"
                block
                onPress={() => {
                  logoutEmitter.emit();
                }}
              />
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
                Verifying…
              </Text>
              <Text variant="body" color="mutedForeground" lineHeight={22} textAlign="center">
                Hang tight. Once confirmed, return to the app and tap &quot;I&apos;ve already
                verified&quot;.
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

  if (token && confirming) {
    return <WorkingOnIt />;
  }

  return (
    <Box flex={1} backgroundColor="background">
      <SafeAreaView style={{ flex: 1 }}>
        <DesktopContainer maxWidth={440}>
          <Box flex={1} paddingHorizontal="xl" justifyContent="space-between">
            <Box paddingTop="l" />

            <Box alignItems="center" paddingVertical="l">
              <Box
                width={72}
                height={72}
                borderRadius="full"
                alignItems="center"
                justifyContent="center"
                marginBottom="xl"
                style={{ backgroundColor: `${theme.colors.primary}12` }}
              >
                <MaterialIcons name="mark-email-read" size={36} color={theme.colors.primary} />
              </Box>

              <Text variant="header" fontSize={26} textAlign="center" marginBottom="s">
                Check your email
              </Text>

              <Text
                variant="body"
                color="mutedForeground"
                lineHeight={22}
                textAlign="center"
                marginBottom="s"
              >
                We sent a verification link to
              </Text>

              {user?.Email && (
                <Box
                  backgroundColor="muted"
                  paddingHorizontal="m"
                  paddingVertical="xs"
                  borderRadius="full"
                  marginBottom="xxl"
                >
                  <Text variant="bodySemiBold" fontSize={13} color="foreground">
                    {user.Email}
                  </Text>
                </Box>
              )}

              {sent && (
                <Box
                  backgroundColor="accent"
                  borderRadius="m"
                  padding="m"
                  marginBottom="xl"
                  width="100%"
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
                      Email sent
                    </Text>
                    <Text variant="caption" color="mutedForeground" marginTop="xs">
                      Check your inbox and spam folder.
                    </Text>
                  </Box>
                </Box>
              )}

              {sendErr && (
                <Box
                  backgroundColor="accent"
                  borderRadius="m"
                  padding="m"
                  marginBottom="xl"
                  width="100%"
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
                  marginBottom="xl"
                  width="100%"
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

              <Box width="100%" gap="m">
                <Button
                  label={
                    confirming
                      ? "Verifying..."
                      : cooldown > 0
                        ? `Resend in ${cooldown}s`
                        : sent
                          ? "Resend email"
                          : sending
                            ? "Sending..."
                            : "Resend email"
                  }
                  variant="primary"
                  block
                  disabled={cooldown > 0 || sending || confirming}
                  onPress={handleResend}
                />

                <Button
                  label={
                    isManualRefreshing
                      ? "Checking status..."
                      : jokeText
                        ? jokeText
                        : "I've already verified"
                  }
                  variant="outline"
                  block
                  disabled={confirming || isManualRefreshing}
                  onPress={handleRefreshStatus}
                />
              </Box>
            </Box>

            <Box paddingBottom="xl" alignItems="center" gap="s">
              <Text variant="caption" color="mutedForeground" textAlign="center" lineHeight={18}>
                Didn&apos;t receive the email? Check spam or wait a moment.
              </Text>
              <Button label="Log Out" variant="link" onPress={() => logoutEmitter.emit()} />
            </Box>
          </Box>
        </DesktopContainer>
      </SafeAreaView>
    </Box>
  );
}
