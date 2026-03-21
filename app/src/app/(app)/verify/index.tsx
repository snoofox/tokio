import React, { useState, useRef, useCallback } from "react";
import { TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Theme } from "@/theme";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/ctx/auth";
import { DesktopContainer } from "@/components/desktop-container";

export default function VerifyScreen() {
  const { user, sendVerificationEmail } = useAuth();
  const theme = useTheme<Theme>();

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

  if (user?.Verified) {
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
                {sent ? "Email Verified" : "Already Verified"}
              </Text>
              <Text variant="body" color="mutedForeground" textAlign="center" marginBottom="xl">
                {sent
                  ? "Your email has been verified. You now have full access to all features."
                  : "Your email has already been verified. You have full access to all features."}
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
                We&apos;ll send a verification link to{" "}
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
