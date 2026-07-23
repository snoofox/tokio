import React, { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Dimensions } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
} from "react-native-reanimated";
import { Box, Text } from "./primitives";
import { MaterialIcons } from "@expo/vector-icons";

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

export const Drawer = ({ visible, onClose, title, children, position = "left" }: DrawerProps) => {
  const translateX = useSharedValue(position === "left" ? -DRAWER_WIDTH : DRAWER_WIDTH);
  const [shouldRender, setShouldRender] = useState(visible);

  if (visible && !shouldRender) {
    setShouldRender(true);
  }

  useEffect(() => {
    if (visible) {
      translateX.value = withTiming(0, { duration: 300 });
    } else {
      translateX.value = withTiming(
        position === "left" ? -DRAWER_WIDTH : DRAWER_WIDTH,
        { duration: 300 },
        (finished) => {
          if (finished) {
            runOnJS(setShouldRender)(false);
          }
        },
      );
    }
  }, [visible, translateX, position]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  if (!shouldRender && !visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()}>
          <Animated.View
            style={[
              styles.drawer,
              animatedStyle,
              {
                [position]: 0,
              },
            ]}
          >
            <Box backgroundColor="card" flex={1} paddingTop="xl" paddingHorizontal="l">
              {title && (
                <Box
                  flexDirection="row"
                  justifyContent="space-between"
                  alignItems="center"
                  marginBottom="l"
                >
                  <Text variant="header">{title}</Text>
                  <Pressable testID="close-button" onPress={onClose} hitSlop={10}>
                    <MaterialIcons name="close" size={24} color="#6B7280" />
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
