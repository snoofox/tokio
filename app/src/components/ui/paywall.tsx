import React from "react";
import { StyleSheet, TouchableOpacity, Dimensions, Modal, Pressable } from "react-native";
import { Box, Text } from "./primitives";
import { Theme } from "@/theme";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import AccessDeniedSvg from "@/assets/svg/undraw_access-denied_krem.svg";
import { Button } from "./button";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

interface PaywallProps {
  isVisible: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
}

export const Paywall = ({
  isVisible,
  onClose,
  title = "Daily Limit Reached",
  description = "Upgrade to Tokio Pro for unlimited access to all features, or wait until tomorrow.",
}: PaywallProps) => {
  const theme = useTheme<Theme>();

  const handleUpgrade = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onClose();
    router.push("/(app)/profile");
  };

  return (
    <Modal visible={isVisible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()} style={styles.content}>
          <Box
            backgroundColor="card"
            borderRadius="xl"
            padding="xl"
            alignItems="center"
            style={styles.shadow}
          >
            <Box marginBottom="l" alignItems="center">
              <AccessDeniedSvg width={SCREEN_WIDTH * 0.5} height={140} />
            </Box>

            <Text variant="subheader" textAlign="center" marginBottom="m">
              {title}
            </Text>

            <Text variant="body" textAlign="center" color="mutedForeground" marginBottom="xl">
              {description}
            </Text>

            <Box width="100%" gap="s">
              <Button label="Upgrade to Pro" onPress={handleUpgrade} block />

              <TouchableOpacity onPress={onClose} activeOpacity={0.7}>
                <Box paddingVertical="m" alignItems="center">
                  <Text variant="caption" color="mutedForeground" fontWeight="600">
                    Maybe Later
                  </Text>
                </Box>
              </TouchableOpacity>
            </Box>
          </Box>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.8)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  content: {
    width: "100%",
    maxWidth: 400,
  },
  shadow: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 4,
  },
});
