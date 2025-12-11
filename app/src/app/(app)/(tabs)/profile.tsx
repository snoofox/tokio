import React from "react";
import {
  ScrollView,
  SafeAreaView,
  Switch,
  TouchableOpacity,
} from "react-native";
import { useTheme } from "@shopify/restyle";
import { Ionicons } from "@expo/vector-icons";
import { Theme } from "@/theme";

import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

type MenuItemProps = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  isDestructive?: boolean;
  hasSwitch?: boolean;
  onPress?: () => void;
  hideArrow?: boolean;
};

const MenuItem = ({
  icon,
  label,
  isDestructive,
  hasSwitch,
  hideArrow,
}: MenuItemProps) => {
  const theme = useTheme<Theme>();
  const iconColor = isDestructive ? theme.colors.error : theme.colors.primary;
  const textColor = isDestructive ? "error" : "mainText";

  return (
    <TouchableOpacity activeOpacity={0.7}>
      <Box
        flexDirection="row"
        alignItems="center"
        justifyContent="space-between"
        paddingVertical="m"
      >
        <Box flexDirection="row" alignItems="center">
          <Box
            backgroundColor="cardSecondaryBackground"
            padding="s"
            borderRadius="m"
            marginRight="m"
          >
            <Ionicons name={icon} size={18} color={iconColor} />
          </Box>
          <Text variant="body" color={textColor} fontWeight="500">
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
            value={true}
          />
        ) : !hideArrow ? (
          <Ionicons
            name="chevron-forward"
            size={18}
            color={theme.colors.muted}
          />
        ) : null}
      </Box>
    </TouchableOpacity>
  );
};

const StatItem = ({ label, value }: { label: string; value: string }) => (
  <Box alignItems="center" flex={1}>
    <Text variant="subheader" color="primary" fontSize={20}>
      {value}
    </Text>
    <Text variant="caption" marginTop="xs">
      {label}
    </Text>
  </Box>
);

// --- Main Screen ---

export default function ProfileScreen() {
  const theme = useTheme<Theme>();

  return (
    <Box flex={1} backgroundColor="mainBackground">
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
          showsVerticalScrollIndicator={false}
        >
          {/* Header Section */}
          <Box
            alignItems="center"
            paddingTop="xl"
            paddingBottom="l"
            paddingHorizontal="m"
          >
            {/* Avatar Circle */}
            <Box
              width={100}
              height={100}
              borderRadius="full"
              backgroundColor="muted"
              borderWidth={1}
              borderColor="border"
              alignItems="center"
              justifyContent="center"
              marginBottom="m"
            >
              {/* FIXED: Changed color="textBlack" to color="mainText" */}
              <Text
                variant="header"
                fontSize={32}
                color="mainText"
                opacity={0.8}
              >
                JD
              </Text>
            </Box>

            {/* User Info */}
            <Text variant="header" fontSize={28}>
              Jane Doe
            </Text>
            <Text
              variant="body"
              color="secondaryText"
              marginTop="xs"
              marginBottom="l"
            >
              jane.doe@tokio.design
            </Text>

            {/* Action Buttons Row */}
            <Box flexDirection="row" alignItems="center">
              {/* Edit Profile Button */}
              <TouchableOpacity activeOpacity={0.8}>
                <Box
                  backgroundColor="primary"
                  paddingVertical="s"
                  paddingHorizontal="xl"
                  borderRadius="m"
                >
                  <Text variant="buttonLabel" color="contrastText">
                    Edit Profile
                  </Text>
                </Box>
              </TouchableOpacity>

              <Box width={theme.spacing.m} />

              {/* Share Icon Button */}
              <TouchableOpacity activeOpacity={0.8}>
                <Box
                  borderColor="primary"
                  borderWidth={1}
                  padding="s"
                  borderRadius="m"
                  width={42}
                  height={42}
                  alignItems="center"
                  justifyContent="center"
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

          {/* Stats Card */}
          <Box paddingHorizontal="m" marginBottom="l">
            <Card
              variant="elevated"
              padding="m"
              backgroundColor="cardPrimaryBackground"
            >
              <Box
                flexDirection="row"
                justifyContent="space-between"
                alignItems="center"
              >
                <StatItem label="Orders" value="12" />
                <Box
                  width={1}
                  height={30}
                  backgroundColor="border"
                  opacity={0.5}
                />
                <StatItem label="Wishlist" value="5" />
                <Box
                  width={1}
                  height={30}
                  backgroundColor="border"
                  opacity={0.5}
                />
                <StatItem label="Reviews" value="4.8" />
              </Box>
            </Card>
          </Box>

          {/* Settings Section */}
          <Box paddingHorizontal="m">
            <Text variant="subheader" marginBottom="s" fontSize={18}>
              Account
            </Text>

            <Card
              paddingHorizontal="m"
              paddingVertical="xs"
              backgroundColor="cardPrimaryBackground"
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

          {/* Preferences Section */}
          <Box paddingHorizontal="m">
            <Text variant="subheader" marginBottom="s" fontSize={18}>
              App Settings
            </Text>

            <Card
              paddingHorizontal="m"
              paddingVertical="xs"
              backgroundColor="cardPrimaryBackground"
            >
              <MenuItem icon="globe-outline" label="Language" />
              <Separator />
              <MenuItem icon="moon-outline" label="Dark Mode" hasSwitch />
            </Card>
          </Box>

          <Box height={32} />

          {/* Subtle Logout */}
          <TouchableOpacity activeOpacity={0.7}>
            <Box
              flexDirection="row"
              alignItems="center"
              justifyContent="center"
              padding="m"
            >
              <Ionicons
                name="log-out-outline"
                size={20}
                color={theme.colors.secondaryText}
              />
              <Text
                variant="body"
                color="secondaryText"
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
