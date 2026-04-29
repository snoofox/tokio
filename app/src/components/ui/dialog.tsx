import React from "react";
import { Modal, Pressable, StyleSheet, Platform, View } from "react-native";
import { Box, Text } from "./primitives";
import { MaterialIcons } from "@expo/vector-icons";

interface DialogProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  dismissable?: boolean;
  minWidth?: number;
}

export const Dialog = ({
  visible,
  onClose,
  title,
  children,
  actions,
  dismissable = true,
  minWidth,
}: DialogProps) => {
  const content = (
    <Pressable style={styles.overlay} onPress={dismissable ? onClose : undefined}>
      <Pressable onPress={(e) => e.stopPropagation()}>
        <Box
          backgroundColor="popover"
          borderRadius="l"
          padding="l"
          maxWidth={400}
          width="90%"
          alignSelf="center"
          style={[styles.shadow, minWidth ? { minWidth } : undefined]}
        >
          {title && (
            <Box
              flexDirection="row"
              justifyContent="space-between"
              alignItems="center"
              marginBottom="m"
            >
              <Text variant="subheader">{title}</Text>
              {dismissable && (
                <Pressable onPress={onClose} hitSlop={10}>
                  <MaterialIcons name="close" size={20} color="#6B7280" />
                </Pressable>
              )}
            </Box>
          )}
          <Box marginBottom={actions ? "l" : "none"}>{children}</Box>
          {actions && (
            <Box flexDirection="row" justifyContent="flex-end" gap="m">
              {actions}
            </Box>
          )}
        </Box>
      </Pressable>
    </Pressable>
  );

  if (Platform.OS === "web") {
    if (!visible) return null;
    return <View style={styles.webOverlay}>{content}</View>;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={dismissable ? onClose : undefined}
    >
      {content}
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  shadow: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  webOverlay: {
    position: "fixed" as "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    display: "flex",
  },
});
