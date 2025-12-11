import React from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Animated,
  Dimensions,
} from "react-native";
import { useEffect, useRef } from "react";
import { Box, Text } from "./primitives";
import { Ionicons } from "@expo/vector-icons";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const DRAWER_WIDTH = SCREEN_WIDTH * 0.8;

type DrawerPosition = "left" | "right";

interface DrawerProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  position?: DrawerPosition;
}

export const Drawer = ({
  visible,
  onClose,
  title,
  children,
  position = "left",
}: DrawerProps) => {
  const translateX = useRef(
    new Animated.Value(position === "left" ? -DRAWER_WIDTH : DRAWER_WIDTH),
  ).current;

  useEffect(() => {
    Animated.timing(translateX, {
      toValue: visible ? 0 : position === "left" ? -DRAWER_WIDTH : DRAWER_WIDTH,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [visible, translateX, position]);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()}>
          <Animated.View
            style={[
              styles.drawer,
              {
                transform: [{ translateX }],
                [position]: 0,
              },
            ]}
          >
            <Box
              backgroundColor="cardPrimaryBackground"
              flex={1}
              paddingTop="xl"
              paddingHorizontal="l"
            >
              {title && (
                <Box
                  flexDirection="row"
                  justifyContent="space-between"
                  alignItems="center"
                  marginBottom="l"
                >
                  <Text variant="header">{title}</Text>
                  <Pressable onPress={onClose} hitSlop={10}>
                    <Ionicons name="close" size={24} color="black" />
                  </Pressable>
                </Box>
              )}
              <Box flex={1}>{children}</Box>
            </Box>
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  drawer: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
  },
});
