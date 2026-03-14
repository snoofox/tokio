import React, { useState } from "react";
import { ScrollView, Switch, TouchableOpacity, Image, Alert, Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons, FontAwesome, FontAwesome5 } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Theme } from "@/theme";

import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useAuth } from "@/ctx/auth";
import { useTheme as useCustomTheme } from "@/ctx/theme";
import { IMAGE_CDN, BASE_URL } from "@/utils/cfg";
import ProfileSkeleton from "@/components/skeletons/profile-skeleton";
import { ShadowBox } from "@/components/ui/shadow-box";
import { DesktopContainer } from "@/components/desktop-container";

import { router } from "expo-router";

type SocialIcon = keyof typeof FontAwesome.glyphMap;

type MenuItemProps = {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  isDestructive?: boolean;
  hasSwitch?: boolean;
  switchValue?: boolean;
  onSwitchChange?: (value: boolean) => void;
  onPress?: () => void;
  hideArrow?: boolean;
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
}: MenuItemProps) => {
  const theme = useTheme<Theme>();
  const textColor = isDestructive ? "destructive" : "foreground";

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.();
      }}
    >
      <Box
        flexDirection="row"
        alignItems="center"
        justifyContent="space-between"
        paddingVertical="m"
      >
        <Box flexDirection="row" alignItems="center">
          <Box backgroundColor="primary" padding="s" borderRadius="s" marginRight="m">
            <MaterialIcons name={icon} size={18} color={theme.colors.white} />
          </Box>
          <Text variant="body" color={textColor} fontWeight="600">
            {label}
          </Text>
        </Box>
        {hasSwitch ? (
          <Switch
            trackColor={{
              false: theme.colors.muted,
              true: theme.colors.primary,
            }}
            thumbColor={theme.colors.white}
            value={switchValue || false}
            onValueChange={onSwitchChange}
          />
        ) : !hideArrow ? (
          <MaterialIcons name="chevron-right" size={24} color={theme.colors.mutedForeground} />
        ) : null}
      </Box>
    </TouchableOpacity>
  );
};

const StatItem = ({ label, value }: { label: string; value: string }) => (
  <Box alignItems="center" flex={1}>
    <Text variant="subheader" color="primary" fontSize={24} fontWeight="900">
      {value}
    </Text>
    <Text variant="caption" marginTop="xs" fontWeight="600">
      {label}
    </Text>
  </Box>
);

export default function ProfileScreen() {
  const { user, handleLogout, refreshUser, deleteAccount, updateProfile } = useAuth();
  const theme = useTheme<Theme>();
  const { theme: currentTheme, toggle: toggleTheme } = useCustomTheme();

  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [notifyModalVisible, setNotifyModalVisible] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState("");

  const handleNotifyToggle = async (value: boolean) => {
    if (!value) {
      setNotifyModalVisible(true);
    } else {
      const result = await updateProfile({ Notify: true });
      if (!result.ok) {
        Alert.alert("Error", result.error || "Failed to update notification settings");
      }
    }
  };

  const confirmDisableNotify = async () => {
    const result = await updateProfile({ Notify: false });
    if (result.ok) {
      setNotifyModalVisible(false);
    } else {
      Alert.alert("Error", result.error || "Failed to update notification settings");
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmationText.toLowerCase() === "delete my account") {
      const result = await deleteAccount();
      if (result.ok) {
        setDeleteModalVisible(false);
      } else {
        Alert.alert("Error", result.error || "Failed to delete account");
      }
    } else {
      Alert.alert("Error", "Confirmation text did not match.");
    }
  };

  React.useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const getProfilePic = () => {
    if (!user?.Avatar) return null;
    const avatar = user.Avatar;
    if (avatar.startsWith("http") || avatar.startsWith("data:")) return avatar;
    return `${BASE_URL}${avatar}`;
  };

  if (!user) {
    return <ProfileSkeleton />;
  }

  const profilePic = getProfilePic();

  return (
    <Box flex={1} backgroundColor="background">
      <SafeAreaView
        style={{ flex: 1, backgroundColor: theme.colors.background }}
        edges={["left", "right", "bottom"]}
      >
        <DesktopContainer maxWidth={600}>
          <ScrollView
            contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
            showsVerticalScrollIndicator={false}
          >
            <Box alignItems="center" paddingTop="xl" paddingBottom="l" paddingHorizontal="m">
              <ShadowBox borderRadius="l" padding="none" offset={4}>
                <Box
                  width={100}
                  height={100}
                  borderRadius="l"
                  backgroundColor="muted"
                  alignItems="center"
                  justifyContent="center"
                  overflow="hidden"
                >
                  {profilePic ? (
                    <Image
                      source={{ uri: profilePic }}
                      style={{ width: "100%", height: "100%" }}
                      resizeMode="cover"
                    />
                  ) : (
                    <FontAwesome5 name="user-astronaut" size={40} color={theme.colors.primary} />
                  )}
                </Box>
              </ShadowBox>

              <Text variant="header" fontSize={28} fontWeight="900" marginTop="m">
                {user.Name || "Anonymous"}
              </Text>
              <Text
                variant="body"
                color="mutedForeground"
                marginTop="xs"
                marginBottom="l"
                fontWeight="500"
              >
                {user.Email}
              </Text>

              <Box flexDirection="row" alignItems="center">
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    router.push("/(tabs)/profile/personal-info");
                  }}
                >
                  <ShadowBox padding="none" offset={3}>
                    <Box
                      backgroundColor="primary"
                      paddingVertical="s"
                      paddingHorizontal="xl"
                      borderRadius="s"
                    >
                      <Text variant="buttonLabel" color="primaryForeground" fontWeight="800">
                        Edit Profile
                      </Text>
                    </Box>
                  </ShadowBox>
                </TouchableOpacity>

                <Box width={theme.spacing.m} />

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)}
                >
                  <ShadowBox padding="none" offset={3}>
                    <Box
                      width={42}
                      height={42}
                      alignItems="center"
                      justifyContent="center"
                      backgroundColor="card"
                      borderRadius="s"
                    >
                      <MaterialIcons name="share" size={20} color={theme.colors.primary} />
                    </Box>
                  </ShadowBox>
                </TouchableOpacity>
              </Box>
            </Box>

            <Box paddingHorizontal="m" marginBottom="l">
              <Card variant="flat" padding="m" backgroundColor="card">
                <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                  <StatItem label="Likes" value={user.Stats?.Likes?.toString() || "0"} />
                  <Box width={2} height={30} backgroundColor="border" />
                  <StatItem label="Comments" value={user.Stats?.Comments?.toString() || "0"} />
                  <Box width={2} height={30} backgroundColor="border" />
                  <StatItem label="Saved" value={user.Stats?.Saved?.toString() || "0"} />
                </Box>
              </Card>
            </Box>

            <Box paddingHorizontal="m">
              <Text variant="subheader" marginBottom="s" fontSize={18} fontWeight="800">
                Account
              </Text>

              <Card
                paddingHorizontal="m"
                paddingVertical="xs"
                backgroundColor="card"
                variant="flat"
              >
                <MenuItem
                  icon="notifications"
                  label="Notifications"
                  hasSwitch
                  switchValue={user.Notify}
                  onSwitchChange={handleNotifyToggle}
                />
                <Separator />
                <MenuItem
                  icon="delete-forever"
                  label="Delete My Account"
                  isDestructive
                  onPress={() => setDeleteModalVisible(true)}
                />
              </Card>
            </Box>

            <Box height={24} />

            <Box paddingHorizontal="m">
              <Text variant="subheader" marginBottom="s" fontSize={18} fontWeight="800">
                App Settings
              </Text>

              <Card
                paddingHorizontal="m"
                paddingVertical="xs"
                backgroundColor="card"
                variant="flat"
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
                  onPress={() => Linking.openURL("https://trytokio.in/privacy-policy")}
                />
                <Separator />
                <MenuItem
                  icon="description"
                  label="Terms of Service"
                  onPress={() => Linking.openURL("https://trytokio.in/tos")}
                />
              </Card>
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
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    Linking.openURL(social.url);
                  }}
                >
                  <Box
                    backgroundColor="card"
                    padding="m"
                    borderRadius="s"
                    alignItems="center"
                    justifyContent="center"
                  >
                    <FontAwesome name={social.id} size={20} color={theme.colors.foreground} />
                  </Box>
                </TouchableOpacity>
              ))}
            </Box>

            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                handleLogout();
              }}
            >
              <Box flexDirection="row" alignItems="center" justifyContent="center" padding="m">
                <MaterialIcons name="logout" size={20} color={theme.colors.mutedForeground} />
                <Text variant="body" color="mutedForeground" marginLeft="s" fontWeight="600">
                  Log Out
                </Text>
              </Box>
            </TouchableOpacity>

            <Box alignItems="center" marginBottom="l">
              <Text variant="caption" opacity={0.5}>
                v1.0.2
              </Text>
            </Box>
          </ScrollView>

          <Dialog
            visible={notifyModalVisible}
            onClose={() => setNotifyModalVisible(false)}
            title="Disable Notifications?"
          >
            <Box>
              <Text variant="body" marginBottom="l" textAlign="center">
                Are you sure? You&apos;ll miss out on price drop alerts, personalized style
                recommendations, and exclusive drops.
              </Text>
              <Box flexDirection="row" gap="m">
                <Button
                  label="Keep Enabled"
                  variant="primary"
                  flex={1}
                  onPress={() => setNotifyModalVisible(false)}
                />
                <Button
                  label="Turn Off"
                  variant="outline"
                  flex={1}
                  onPress={confirmDisableNotify}
                />
              </Box>
            </Box>
          </Dialog>

          <Dialog
            visible={deleteModalVisible}
            onClose={() => {
              setDeleteModalVisible(false);
              setDeleteConfirmationText("");
            }}
            title="Delete Account"
          >
            <Box>
              <Text variant="body" marginBottom="m">
                This action is permanent and cannot be undone. You will also lose access to all
                premium features if you have purchased any.
              </Text>
              <Text variant="body" marginBottom="m">
                Please type{" "}
                <Text fontWeight="800" color="destructive">
                  delete my account
                </Text>{" "}
                to confirm.
              </Text>
              <Input
                placeholder="Type here..."
                value={deleteConfirmationText}
                onChangeText={setDeleteConfirmationText}
                autoCapitalize="none"
                marginBottom="l"
              />
              <Box flexDirection="row" gap="m">
                <Button
                  label="Cancel"
                  variant="outline"
                  flex={1}
                  onPress={() => {
                    setDeleteModalVisible(false);
                    setDeleteConfirmationText("");
                  }}
                />
                <Button
                  label="Delete"
                  variant="primary"
                  flex={1}
                  onPress={handleDeleteAccount}
                  disabled={deleteConfirmationText.toLowerCase() !== "delete my account"}
                />
              </Box>
            </Box>
          </Dialog>
        </DesktopContainer>
      </SafeAreaView>
    </Box>
  );
}
