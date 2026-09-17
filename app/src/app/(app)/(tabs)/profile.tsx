import React, { useState } from "react";
import { useDisclosure } from "@/hooks/use-disclosure";
import {
  ScrollView,
  Switch,
  TouchableOpacity,
  Image,
  Linking,
  ActivityIndicator,
  Share,
  Platform,
  GestureResponderEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons, FontAwesome } from "@expo/vector-icons";
import { Theme } from "@/theme";

import { Box, Text } from "@/components/ui/primitives";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { logoutEmitter } from "@/utils/logout";
import { useTheme as useCustomTheme } from "@/ctx/theme";
import { SITE_URL } from "@/utils/cfg";
import { DesktopContainer } from "@/components/ui/container";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Shimmer } from "@/components/ui/shimmer";
import { Avatar } from "@/components/ui/avatar";
import { AxiosError } from "axios";
import { AnyError } from "@/types/api";
import { queryClient } from "@/libs/query";
import { toast } from "@/libs/toast";
import { User } from "@/ctx/auth";
import Await from "@/components/ui/await";

import http from "@/libs/http";

import { Link } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { thumbURL } from "@/utils/image";

type SocialIcon = keyof typeof FontAwesome.glyphMap;

type MenuItemProps = {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  isDestructive?: boolean;
  hasSwitch?: boolean;
  switchValue?: boolean;
  onSwitchChange?: (value: boolean) => void;
  onPress?: (e?: GestureResponderEvent) => void;
  hideArrow?: boolean;
  isLoading?: boolean;
  testID?: string;
};

const MenuItem = ({
  icon,
  label,
  isDestructive,
  hasSwitch,
  switchValue,
  onSwitchChange,
  onPress,
  hideArrow,
  isLoading = false,
  testID,
}: MenuItemProps) => {
  const theme = useTheme<Theme>();
  const textColor = isDestructive ? "destructive" : "foreground";

  return (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress} testID={testID}>
      <Box
        flexDirection="row"
        alignItems="center"
        justifyContent="space-between"
        paddingVertical="m"
      >
        <Box flexDirection="row" alignItems="center">
          <Box width={32} alignItems="center" marginRight="m">
            <MaterialIcons
              name={icon}
              size={20}
              color={isDestructive ? theme.colors.destructive : theme.colors.mutedForeground}
            />
          </Box>
          <Text variant="bodyMedium" color={textColor}>
            {label}
          </Text>
        </Box>
        {hasSwitch ? (
          isLoading ? (
            <ActivityIndicator size="small" color={theme.colors.mutedForeground} />
          ) : (
            <Switch
              trackColor={{
                false: theme.colors.muted,
                true: theme.colors.primary,
              }}
              thumbColor={theme.colors.white}
              value={switchValue || false}
              onValueChange={onSwitchChange}
            />
          )
        ) : !hideArrow ? (
          <MaterialIcons name="chevron-right" size={20} color={theme.colors.mutedForeground} />
        ) : null}
      </Box>
    </TouchableOpacity>
  );
};

const StatItem = ({ label, value }: { label: string; value: string }) => (
  <Box alignItems="center" flex={1}>
    <Text variant="subheader" color="primary" fontSize={24}>
      {value}
    </Text>
    <Text variant="captionSemiBold" marginTop="xs">
      {label}
    </Text>
  </Box>
);

export default function ProfileScreen() {
  const theme = useTheme<Theme>();
  const { theme: currentTheme, toggle: toggleTheme } = useCustomTheme();

  const deleteDialog = useDisclosure();
  const [deleteConfirmationText, setDeleteConfirmationText] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const query = useQuery<User, AnyError>({
    queryKey: ["/auth/me"],
  });

  const { mutate: deleteAccount, isPending: deleteLoading } = useMutation({
    mutationFn: () => http.delete("/auth/me"),
    onSettled: () => deleteDialog.close(),
    onSuccess: () => logoutEmitter.emit(),
    onError: (err: unknown) => {
      const axiosErr = err as AxiosError<{ error: string }>;
      const msg = axiosErr.response?.data?.error || "Couldn't delete your account. Try again.";
      toast.error(msg);
    },
  });

  const { mutate: toggleNotify, isPending: notifyLoading } = useMutation({
    mutationFn: (notify: boolean) => http.put("/auth/me", { notify }),
    onMutate: (notify) => {
      const prev = queryClient.getQueryData<User>(["/auth/me"]);
      queryClient.setQueryData<User>(["/auth/me"], (old) =>
        old ? { ...old, Notify: notify } : old,
      );
      return { prev };
    },
    onError: (err: unknown, _, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(["/auth/me"], ctx.prev);
      const axiosErr = err as AxiosError<{ error: string }>;
      toast.error(axiosErr.response?.data?.error || "Couldn't save that change. Try again.");
    },
  });

  const handleOpenLegal = async (path: "/privacy-policy" | "/tos") => {
    try {
      await WebBrowser.openBrowserAsync(`${SITE_URL}${path}`);
    } catch (err) {
      console.error("Couldn't open page:", err);
      toast.error("Couldn't open that page. Try again.");
    }
  };

  const handleShare = async () => {
    const shareUrl = SITE_URL;

    if (typeof window !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "tokio - AI Stylist",
          text: "I found this app called tokio. Check it out!",
          url: shareUrl,
        });
      } catch (err) {
        console.error("Share failed:", err);
      }
      return;
    }

    try {
      if (Platform.OS !== "web") {
        await Share.share({
          message: `Check out tokio - Your Personal AI Stylist! ${shareUrl}`,
          url: shareUrl,
          title: "tokio - AI Stylist",
        });
      } else {
        await Linking.openURL(
          `https://twitter.com/intent/tweet?text=Check%20out%20tokio%20-%20Your%20AI%20Stylist!&url=${shareUrl}`,
        );
      }
    } catch (err) {
      console.error("Share failed:", err);
    }
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right"]}
    >
      <DesktopContainer maxWidth={600}>
        <Await state={query} fallback={<Skeleton />}>
          {(user) => (
            <>
              <ScrollView
                contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
                showsVerticalScrollIndicator={false}
              >
                <Box alignItems="center" paddingTop="xl" paddingBottom="l" paddingHorizontal="m">
                  {user.Avatar ? (
                    <Box
                      width={100}
                      height={100}
                      borderRadius="full"
                      backgroundColor="muted"
                      alignItems="center"
                      justifyContent="center"
                      overflow="hidden"
                      style={{
                        shadowColor: "#000",
                        shadowOffset: { width: 0, height: 2 },
                        shadowOpacity: 0.08,
                        shadowRadius: 8,
                        elevation: 3,
                      }}
                    >
                      <Image
                        source={{ uri: thumbURL(user.Avatar) }}
                        style={{ width: "100%", height: "100%" }}
                        resizeMode="cover"
                      />
                    </Box>
                  ) : (
                    <Avatar name={user?.Name || "Anon"} size={100} />
                  )}

                  <Text variant="header" fontSize={28} marginTop="m">
                    {user?.Name || "Anon"}
                  </Text>
                  <Text
                    variant="bodyMedium"
                    color="mutedForeground"
                    marginTop="xs"
                    marginBottom="l"
                  >
                    {user?.Email}
                  </Text>

                  <Box flexDirection="row" alignItems="center">
                    <Link href="/profile/personal" asChild>
                      <TouchableOpacity activeOpacity={0.8}>
                        <Box
                          backgroundColor="primary"
                          paddingVertical="s"
                          paddingHorizontal="xl"
                          borderRadius="m"
                        >
                          <Text variant="buttonLabel" color="primaryForeground">
                            Edit Profile
                          </Text>
                        </Box>
                      </TouchableOpacity>
                    </Link>

                    <Box width={theme.spacing.m} />

                    <TouchableOpacity activeOpacity={0.8} onPress={handleShare}>
                      <Box
                        width={42}
                        height={42}
                        alignItems="center"
                        justifyContent="center"
                        backgroundColor="card"
                        borderRadius="m"
                        borderWidth={1}
                        borderColor="muted"
                      >
                        <MaterialIcons name="share" size={20} color={theme.colors.primary} />
                      </Box>
                    </TouchableOpacity>
                  </Box>
                </Box>

                <Box paddingHorizontal="m" marginBottom="l">
                  <Box borderRadius="m" padding="m" backgroundColor="card">
                    <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                      <StatItem label="Likes" value={user?.Stats?.likes?.toString() || "0"} />
                      <Separator orientation="vertical" thickness={1} height={24} />
                      <StatItem label="Comments" value={user?.Stats?.comments?.toString() || "0"} />
                    </Box>
                  </Box>
                </Box>

                <Box paddingHorizontal="m">
                  <Text variant="subheader" marginBottom="s" fontSize={18}>
                    Account
                  </Text>

                  <Box
                    borderRadius="m"
                    paddingHorizontal="m"
                    paddingVertical="xs"
                    backgroundColor="card"
                  >
                    <Link href="/(app)/wallet" asChild>
                      <MenuItem icon="account-balance-wallet" label="Wallet" />
                    </Link>
                    <Separator />
                    <MenuItem
                      icon="notifications"
                      label="Notifications"
                      hasSwitch
                      switchValue={user?.Notify}
                      onSwitchChange={toggleNotify}
                      isLoading={notifyLoading}
                      testID="menu-notifications"
                    />
                    <Separator />
                    <MenuItem
                      icon="delete-forever"
                      label="Delete My Account"
                      isDestructive
                      onPress={deleteDialog.open}
                      testID="menu-delete-account"
                    />
                  </Box>
                </Box>

                <Box height={24} />

                <Box paddingHorizontal="m">
                  <Text variant="subheader" marginBottom="s" fontSize={18}>
                    App Settings
                  </Text>

                  <Box
                    borderRadius="m"
                    paddingHorizontal="m"
                    paddingVertical="xs"
                    backgroundColor="card"
                  >
                    <MenuItem
                      icon="dark-mode"
                      label="Dark Mode"
                      hasSwitch
                      switchValue={currentTheme === "dark"}
                      onSwitchChange={(value) => toggleTheme(value ? "dark" : "light")}
                    />
                    <Separator />
                    <MenuItem
                      icon="security"
                      label="Privacy Policy"
                      onPress={() => handleOpenLegal("/privacy-policy")}
                      testID="menu-privacy-policy"
                    />
                    <Separator />
                    <MenuItem
                      icon="description"
                      label="Terms of Service"
                      onPress={() => handleOpenLegal("/tos")}
                      testID="menu-terms-of-service"
                    />
                  </Box>
                </Box>

                <Box height={32} />

                <Box flexDirection="row" justifyContent="center" gap="l" marginBottom="xl">
                  {[
                    { id: "instagram" as SocialIcon, url: "https://instagram.com/trytokio" },
                    { id: "twitter" as SocialIcon, url: "https://twitter.com/trytokio" },
                    { id: "youtube" as SocialIcon, url: "https://youtube.com/@trytokio" },
                    { id: "pinterest" as SocialIcon, url: "https://pinterest.com/trytokio" },
                  ].map((social) => (
                    <TouchableOpacity
                      key={social.id}
                      activeOpacity={0.7}
                      onPress={() => {
                        Linking.openURL(social.url);
                      }}
                    >
                      <Box
                        width={44}
                        height={44}
                        borderRadius="full"
                        backgroundColor="muted"
                        alignItems="center"
                        justifyContent="center"
                      >
                        <FontAwesome
                          name={social.id}
                          size={18}
                          color={theme.colors.mutedForeground}
                        />
                      </Box>
                    </TouchableOpacity>
                  ))}
                </Box>

                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={isLoggingOut}
                  onPress={() => {
                    if (isLoggingOut) return;
                    setIsLoggingOut(true);
                    logoutEmitter.emit();
                  }}
                  testID="logout-btn"
                >
                  <Box flexDirection="row" alignItems="center" justifyContent="center" padding="m">
                    {isLoggingOut ? (
                      <ActivityIndicator size="small" color={theme.colors.mutedForeground} />
                    ) : (
                      <MaterialIcons name="logout" size={20} color={theme.colors.mutedForeground} />
                    )}
                    <Text variant="bodySemiBold" color="mutedForeground" marginLeft="s">
                      {isLoggingOut ? "Logging out…" : "Log Out"}
                    </Text>
                  </Box>
                </TouchableOpacity>

                <Box alignItems="center" marginBottom="xxl" marginTop="l" opacity={0.3}>
                  <Text
                    variant="header"
                    fontSize={24}
                    letterSpacing={-1}
                    color="mutedForeground"
                    numberOfLines={1}
                    includeFontPadding={false}
                  >
                    || ||| | || ||| || ||| | || |||
                  </Text>
                  <Text
                    variant="captionExtraBold"
                    fontSize={10}
                    letterSpacing={6}
                    marginTop="xs"
                    color="mutedForeground"
                  >
                    VER-1.0.2
                  </Text>
                </Box>
              </ScrollView>

              <Dialog
                visible={deleteDialog.isOpen}
                onClose={() => {
                  deleteDialog.close();
                  setDeleteConfirmationText("");
                }}
                title="Delete your account?"
              >
                <Box>
                  <Text variant="body" marginBottom="m">
                    This is permanent. You&apos;ll lose all your data, including any remaining
                    credits.
                  </Text>
                  <Text variant="body" marginBottom="m">
                    Please type{" "}
                    <Text variant="bodyExtraBold" color="destructive">
                      delete my account
                    </Text>{" "}
                    to confirm.
                  </Text>
                  <Input
                    placeholder="delete my account"
                    value={deleteConfirmationText}
                    onChangeText={setDeleteConfirmationText}
                    autoCapitalize="none"
                    marginBottom="l"
                    testID="delete-account-input"
                  />
                  <Box flexDirection="row" gap="m">
                    <Button
                      label="Cancel"
                      variant="outline"
                      flex={1}
                      onPress={() => {
                        deleteDialog.close();
                        setDeleteConfirmationText("");
                      }}
                    />
                    <Button
                      label="Delete account"
                      variant="primary"
                      flex={1}
                      isLoading={deleteLoading}
                      onPress={deleteAccount}
                      disabled={deleteConfirmationText.toLowerCase() !== "delete my account"}
                      testID="delete-account-confirm-btn"
                    />
                  </Box>
                </Box>
              </Dialog>
            </>
          )}
        </Await>
      </DesktopContainer>
    </SafeAreaView>
  );
}

function Skeleton() {
  return (
    <Box flex={1} testID="profile-skeleton">
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header Skeleton */}
        <Box alignItems="center" paddingTop="xl" paddingBottom="l" paddingHorizontal="m">
          <Shimmer width={100} height={100} borderRadius={12} style={{ marginBottom: 16 }} />

          <Shimmer height={28} width={180} />
          <Shimmer height={16} width={140} style={{ marginTop: 8, marginBottom: 24 }} />

          <Box flexDirection="row" alignItems="center">
            <Shimmer height={42} width={120} />
            <Box width={16} />
            <Shimmer height={42} width={42} />
          </Box>
        </Box>

        {/* Stats Skeleton */}
        <Box paddingHorizontal="m" marginBottom="l">
          <Box borderRadius="m" padding="m" backgroundColor="card">
            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              {[1, 2, 3].map((i) => (
                <Box key={i} alignItems="center" flex={1}>
                  <Shimmer height={24} width={40} style={{ marginBottom: 4 }} />
                  <Shimmer height={12} width={50} />
                </Box>
              ))}
            </Box>
          </Box>
        </Box>

        {/* Menu Sections Skeleton */}
        {[1, 2].map((section) => (
          <Box key={section} paddingHorizontal="m" marginBottom="l">
            <Shimmer height={18} width={100} style={{ marginBottom: 12 }} />

            <Box borderRadius="m" paddingHorizontal="m" paddingVertical="xs" backgroundColor="card">
              {[1, 2, 3].map((_item, idx) => (
                <Box
                  key={idx}
                  paddingVertical="m"
                  flexDirection="row"
                  alignItems="center"
                  justifyContent="space-between"
                >
                  <Box flexDirection="row" alignItems="center">
                    <Shimmer height={32} width={32} style={{ marginRight: 16 }} />
                    <Shimmer height={16} width={120} />
                  </Box>
                  <Shimmer height={24} width={24} borderRadius={12} />
                </Box>
              ))}
            </Box>
          </Box>
        ))}
      </ScrollView>
    </Box>
  );
}
