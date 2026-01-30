import React from "react";
import { ScrollView, Switch, TouchableOpacity, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { Theme } from "@/theme";

import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/ctx/auth";
import { useTheme as useCustomTheme } from "@/ctx/theme";
import { IMAGE_CDN } from "@/utils/cfg";

import { router } from "expo-router";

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
  const iconColor = isDestructive
    ? theme.colors.destructive
    : theme.colors.primary;
  const textColor = isDestructive ? "destructive" : "foreground";

  return (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress}>
      <Box
        flexDirection="row"
        alignItems="center"
        justifyContent="space-between"
        paddingVertical="m"
      >
        <Box flexDirection="row" alignItems="center">
          <Box
            backgroundColor="primary"
            padding="s"
            borderRadius="s"
            marginRight="m"
            borderWidth={2}
            borderColor="border"
          >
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
          <MaterialIcons
            name="chevron-right"
            size={24}
            color={theme.colors.mutedForeground}
          />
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
  const { user, handleLogout, refreshUser } = useAuth();
  const theme = useTheme<Theme>();
  const { theme: currentTheme, toggle: toggleTheme } = useCustomTheme();

  React.useEffect(() => {
    refreshUser();
  }, []);

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const getProfilePic = () => {
    if (!user?.Pics) return null;
    try {
      const pics = Array.isArray(user.Pics) ? user.Pics : JSON.parse(user.Pics as string);
      if (pics && pics.length > 0) {
        return pics[0];
      }
    } catch (e) {
      console.log("Error parsing pics", e);
    }
    return null;
  };

  if (!user) {
    return (
      <Box flex={1} backgroundColor="background" justifyContent="center" alignItems="center">
        <Text>Loading profile...</Text>
      </Box>
    );
  }

  const profilePic = getProfilePic();

  return (
    <Box flex={1} backgroundColor="background">
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
          showsVerticalScrollIndicator={false}
        >
          <Box
            alignItems="center"
            paddingTop="xl"
            paddingBottom="l"
            paddingHorizontal="m"
          >
            <Box
              width={100}
              height={100}
              borderRadius="l"
              backgroundColor="muted"
              borderWidth={3}
              borderColor="border"
              alignItems="center"
              justifyContent="center"
              marginBottom="m"
              overflow="hidden"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 3, height: 3 },
                shadowOpacity: 1,
                shadowRadius: 0,
                elevation: 3,
              }}
            >
              {profilePic ? (
                 <Image
                   source={{ uri: `${IMAGE_CDN}${profilePic}` }}
                   style={{ width: "100%", height: "100%" }}
                   resizeMode="cover"
                 />
              ) : (
                <Text
                    variant="header"
                    fontSize={32}
                    color="foreground"
                    fontWeight="900"
                >
                    {getInitials(user.Name || "User")}
                </Text>
              )}
            </Box>

            <Text variant="header" fontSize={28} fontWeight="900">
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
              <TouchableOpacity activeOpacity={0.8}>
                <Box
                  backgroundColor="primary"
                  paddingVertical="s"
                  paddingHorizontal="xl"
                  borderRadius="s"
                  borderWidth={3}
                  borderColor="border"
                  style={{
                    shadowColor: "#000",
                    shadowOffset: { width: 3, height: 3 },
                    shadowOpacity: 1,
                    shadowRadius: 0,
                    elevation: 3,
                  }}
                >
                  <Text variant="buttonLabel" color="primaryForeground" fontWeight="800">
                    Edit Profile
                  </Text>
                </Box>
              </TouchableOpacity>

              <Box width={theme.spacing.m} />

              <TouchableOpacity activeOpacity={0.8}>
                <Box
                  borderColor="border"
                  borderWidth={3}
                  padding="s"
                  borderRadius="s"
                  width={42}
                  height={42}
                  alignItems="center"
                  justifyContent="center"
                  backgroundColor="card"
                  style={{
                    shadowColor: "#000",
                    shadowOffset: { width: 3, height: 3 },
                    shadowOpacity: 1,
                    shadowRadius: 0,
                    elevation: 3,
                  }}
                >
                  <MaterialIcons
                    name="share"
                    size={20}
                    color={theme.colors.primary}
                  />
                </Box>
              </TouchableOpacity>
            </Box>
          </Box>

          <Box paddingHorizontal="m" marginBottom="l">
            <Card variant="flat" padding="m" backgroundColor="card">
              <Box
                flexDirection="row"
                justifyContent="space-between"
                alignItems="center"
              >
                <StatItem label="Orders" value="12" />
                <Box
                  width={2}
                  height={30}
                  backgroundColor="border"
                />
                <StatItem label="Wishlist" value="5" />
                <Box
                  width={2}
                  height={30}
                  backgroundColor="border"
                />
                <StatItem label="Reviews" value="4.8" />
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
                icon="person"
                label="Personal Information"
                onPress={() => router.push("/personal-info")}
              />
              <Separator />
              <MenuItem icon="credit-card" label="Payment Methods" />
              <Separator />
              <MenuItem
                icon="notifications"
                label="Notifications"
                hasSwitch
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
              <MenuItem icon="language" label="Language" />
              <Separator />
              <MenuItem
                icon="dark-mode"
                label="Dark Mode"
                hasSwitch
                switchValue={currentTheme === "dark"}
                onSwitchChange={(value) => toggleTheme(value ? "dark" : "light")}
              />
            </Card>
          </Box>

          <Box height={32} />

          <TouchableOpacity activeOpacity={0.7} onPress={handleLogout}>
            <Box
              flexDirection="row"
              alignItems="center"
              justifyContent="center"
              padding="m"
            >
              <MaterialIcons
                name="logout"
                size={20}
                color={theme.colors.mutedForeground}
              />
              <Text
                variant="body"
                color="mutedForeground"
                marginLeft="s"
                fontWeight="600"
              >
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
      </SafeAreaView>
    </Box>
  );
}
