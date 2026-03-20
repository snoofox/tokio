import React, { useState, useEffect, useRef, useCallback } from "react";
import { TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { Theme } from "@/theme";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/ctx/auth";
import { DesktopContainer } from "@/components/desktop-container";
import http from "@/utils/http";

type VerifyState = "send" | "verifying" | "success" | "error";

const errorMessages: Record<string, string> = {
  missing_token: "The verification link is missing a token.",
  invalid_token: "This link is no longer valid. It may have already been used.",
  expired: "This verification link expired. Request a new one.",
  server_error: "Something went wrong on our end. Please try again.",
};

export default function VerifyScreen() {
  const { user, sendVerificationEmail, refreshUser } = useAuth();
  const theme = useTheme<Theme>();
  const { token } = useLocalSearchParams<{ token?: string }>();

  const [verifyState, setVerifyState] = useState<VerifyState>(token ? "verifying" : "send");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sendError, setSendError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return clearTimer;
  }, [clearTimer]);

  const startCooldown = (seconds: number) => {
    setCooldown(seconds);
    clearTimer();
    timerRef.current = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearTimer();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    const verify = async () => {
      try {
        await http.get(`/auth/verify-email/confirm?token=${token}`);
        if (!cancelled) {
          refreshUser();
          setVerifyState("success");
        }
      } catch (err) {
        if (cancelled) return;
        const e = err as { response?: { data?: { error?: string } } };
        const reason = e.response?.data?.error || "server_error";
        setVerifyError(errorMessages[reason] || errorMessages.server_error);
        setVerifyState("error");
      }
    };

    verify();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSend = async () => {
    setSendError(null);
    setSending(true);
    const result = await sendVerificationEmail();
    setSending(false);

    if (result.ok) {
      setSent(true);
      startCooldown(60);
    } else if (result.status === 429 && result.retryAfter) {
      startCooldown(result.retryAfter);
    } else {
      setSendError(result.error || "Failed to send verification email");
    }
  };

  if (user?.Verified && verifyState === "send") {
    return (
      <Box flex={1} backgroundColor="background">
        <SafeAreaView style={{ flex: 1 }}>
          <DesktopContainer maxWidth={480}>
            <Box flex={1} alignItems="center" justifyContent="center" paddingHorizontal="xl">
              <Box
                width={80}
                height={80}
                borderRadius="full"
                alignItems="center"
                justifyContent="center"
                marginBottom="l"
                style={{ backgroundColor: `${theme.colors.green}20` }}
              >
                <MaterialIcons name="verified" size={40} color={theme.colors.green} />
              </Box>
              <Text variant="header" fontSize={24} marginBottom="s" textAlign="center">
                Already Verified
              </Text>
              <Text variant="body" color="mutedForeground" textAlign="center" marginBottom="xl">
                Your email has already been verified. You have full access to all features.
              </Text>
              <Box width="100%" maxWidth={320}>
                <Button
                  label="Go to Profile"
                  variant="primary"
                  block
                  onPress={() => router.replace("/(tabs)/profile")}
                />
              </Box>
            </Box>
          </DesktopContainer>
        </SafeAreaView>
      </Box>
    );
  }

  if (verifyState === "verifying") {
    return (
      <Box flex={1} backgroundColor="background">
        <SafeAreaView style={{ flex: 1 }}>
          <DesktopContainer maxWidth={480}>
            <Box flex={1} alignItems="center" justifyContent="center" paddingHorizontal="xl">
              <MaterialIcons
                name="hourglass-empty"
                size={40}
                color={theme.colors.mutedForeground}
              />
              <Text variant="header" fontSize={20} marginTop="l" marginBottom="s">
                Verifying...
              </Text>
              <Text variant="body" color="mutedForeground" textAlign="center">
                Please wait while we verify your email.
              </Text>
            </Box>
          </DesktopContainer>
        </SafeAreaView>
      </Box>
    );
  }

  if (verifyState === "success") {
    return (
      <Box flex={1} backgroundColor="background">
        <SafeAreaView style={{ flex: 1 }}>
          <DesktopContainer maxWidth={480}>
            <Box flex={1} alignItems="center" justifyContent="center" paddingHorizontal="xl">
              <Box
                width={80}
                height={80}
                borderRadius="full"
                alignItems="center"
                justifyContent="center"
                marginBottom="l"
                style={{ backgroundColor: `${theme.colors.green}20` }}
              >
                <MaterialIcons name="check-circle" size={40} color={theme.colors.green} />
              </Box>
              <Text variant="header" fontSize={24} marginBottom="s" textAlign="center">
                Email Verified
              </Text>
              <Text variant="body" color="mutedForeground" textAlign="center" marginBottom="xl">
                Your email has been verified. You now have full access to all features.
              </Text>
              <Box width="100%" maxWidth={320}>
                <Button
                  label="Go to Profile"
                  variant="primary"
                  block
                  onPress={() => router.replace("/(tabs)/profile")}
                />
              </Box>
            </Box>
          </DesktopContainer>
        </SafeAreaView>
      </Box>
    );
  }

  if (verifyState === "error") {
    return (
      <Box flex={1} backgroundColor="background">
        <SafeAreaView style={{ flex: 1 }}>
          <DesktopContainer maxWidth={480}>
            <Box flex={1} alignItems="center" justifyContent="center" paddingHorizontal="xl">
              <Box
                width={80}
                height={80}
                borderRadius="full"
                alignItems="center"
                justifyContent="center"
                marginBottom="l"
                style={{ backgroundColor: `${theme.colors.destructive}20` }}
              >
                <MaterialIcons name="error-outline" size={40} color={theme.colors.destructive} />
              </Box>
              <Text variant="header" fontSize={24} marginBottom="s" textAlign="center">
                Verification Failed
              </Text>
              <Text
                variant="body"
                color="mutedForeground"
                textAlign="center"
                marginBottom="xl"
                lineHeight={22}
              >
                {verifyError}
              </Text>
              <Box width="100%" maxWidth={320} gap="m">
                <Button
                  label="Request New Link"
                  variant="primary"
                  block
                  onPress={() => router.replace("/(app)/verify")}
                />
                <Button
                  label="Go Home"
                  variant="outline"
                  block
                  onPress={() => router.replace("/(tabs)/home")}
                />
              </Box>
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
            <Box paddingTop="l" marginBottom="s">
              <TouchableOpacity onPress={() => router.back()} hitSlop={12}>
                <MaterialIcons name="arrow-back" size={24} color={theme.colors.foreground} />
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
                We'll send a verification link to{" "}
                <Text variant="bodyExtraBold" color="foreground">
                  {user?.Email}
                </Text>
                . Click the link to verify your account and unlock all features.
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

              <Button
                label={
                  cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : sent
                      ? "Resend Email"
                      : sending
                        ? "Sending..."
                        : "Send Verification Email"
                }
                variant="primary"
                block
                disabled={cooldown > 0 || sending}
                onPress={handleSend}
              />

              {cooldown > 0 && (
                <Text variant="caption" color="mutedForeground" textAlign="center" marginTop="m">
                  You can request another email in {cooldown} second{cooldown !== 1 ? "s" : ""}
                </Text>
              )}
            </Box>

            <Box paddingBottom="xl">
              <Text variant="caption" color="mutedForeground" textAlign="center" lineHeight={18}>
                Didn't receive the email? Check your spam folder or wait for the cooldown to resend.
              </Text>
            </Box>
          </Box>
        </DesktopContainer>
      </SafeAreaView>
    </Box>
  );
}
