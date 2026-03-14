import React from "react";
import { Modal, Pressable, StyleSheet } from "react-native";
import { Box, Text } from "./primitives";
import { MaterialIcons } from "@expo/vector-icons";

interface DialogProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  dismissable?: boolean;
}

export const Dialog = ({
  visible,
  onClose,
  title,
  children,
  actions,
  dismissable = true,
}: DialogProps) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={dismissable ? onClose : undefined}
    >
      <Pressable style={styles.overlay} onPress={dismissable ? onClose : undefined}>
        <Pressable onPress={(e) => e.stopPropagation()}>
          <Box position="relative" margin="m">
            <Box
              position="absolute"
              top={3}
              left={3}
              right={-3}
              bottom={-3}
              backgroundColor="shadow"
              borderRadius="l"
            />
            <Box
              backgroundColor="popover"
              borderWidth={2}
              borderColor="border"
              borderRadius="l"
              padding="l"
              maxWidth={400}
              width="90%"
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
          </Box>
        </Pressable>
      </Pressable>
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
});
