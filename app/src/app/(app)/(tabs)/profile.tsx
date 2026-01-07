import React from "react";
import { ScrollView, Switch, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";
import { Ionicons } from "@expo/vector-icons";
import { Theme } from "@/theme";

import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/ctx/auth";
import { useTheme as useCustomTheme } from "@/ctx/theme";

type MenuItemProps = {
  icon: keyof typeof Ionicons.glyphMap;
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
            <Ionicons name={icon} size={18} color={theme.colors.white} />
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
          <Ionicons
            name="chevron-forward"
            size={18}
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
  const { handleLogout } = useAuth();
  const theme = useTheme<Theme>();
  const { theme: currentTheme, toggle: toggleTheme } = useCustomTheme();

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
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 3, height: 3 },
                shadowOpacity: 1,
                shadowRadius: 0,
                elevation: 3,
              }}
            >
              <Text
                variant="header"
                fontSize={32}
                color="foreground"
                fontWeight="900"
              >
                JD
              </Text>
            </Box>

            <Text variant="header" fontSize={28} fontWeight="900">
              Jane Doe
            </Text>
            <Text
              variant="body"
              color="mutedForeground"
              marginTop="xs"
              marginBottom="l"
              fontWeight="500"
            >
              jane.doe@tokio.design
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
                  <Ionicons
                    name="share-outline"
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
              <MenuItem icon="person-outline" label="Personal Information" />
              <Separator />
              <MenuItem icon="card-outline" label="Payment Methods" />
              <Separator />
              <MenuItem
                icon="notifications-outline"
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
              <MenuItem icon="globe-outline" label="Language" />
              <Separator />
              <MenuItem
                icon="moon-outline"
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
              <Ionicons
                name="log-out-outline"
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
