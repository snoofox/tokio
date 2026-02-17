import React, { useState, useRef, useEffect } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from "react-native-reanimated";
import { Box, Text } from "./primitives";
import { Theme } from "@/theme";

interface DropdownItem {
  label: string;
  onPress: () => void;
  icon?: string;
  disabled?: boolean;
  color?: keyof Theme["colors"];
}

interface DropdownMenuProps {
  trigger: React.ReactNode;
  items: DropdownItem[];
}

export const DropdownMenu = ({ trigger, items }: DropdownMenuProps) => {
  const [visible, setVisible] = useState(false);
  const [layout, setLayout] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const scale = useSharedValue(0);
  const triggerRef = useRef<View>(null);

  useEffect(() => {
    scale.value = withTiming(visible ? 1 : 0, { duration: 200 });
  }, [visible, scale]);

  const open = () => {
    triggerRef.current?.measure(
      (_x: number, _y: number, w: number, h: number, px: number, py: number) => {
        setLayout({ x: px, y: py, w, h });
        setVisible(true);
      },
    );
  };

  const close = () => setVisible(false);

  const handleItemPress = (item: DropdownItem) => {
    if (item.disabled) return;
    item.onPress();
    close();
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: scale.value,
  }));

  return (
    <>
      <Pressable ref={triggerRef} onPress={open}>
        {trigger}
      </Pressable>

      <Modal visible={visible} transparent onRequestClose={close}>
        <Pressable style={styles.overlay} onPress={close}>
          <Animated.View
            style={[
              styles.menu,
              {
                top: layout.y + layout.h + 4,
                left: layout.x,
              },
              animatedStyle,
            ]}
          >
            <Box position="relative">
              <Box
                position="absolute"
                top={4}
                left={4}
                right={-4}
                bottom={-4}
                backgroundColor="shadow"
                borderRadius="m"
              />
              <Box
                backgroundColor="popover"
                borderRadius="m"
                borderWidth={2}
                borderColor="border"
                padding="xs"
                minWidth={160}
              >
                {items.map((item, idx) => (
                  <Pressable
                    key={idx}
                    onPress={() => handleItemPress(item)}
                    disabled={item.disabled}
                    style={({ pressed }) => ({
                      opacity: pressed || item.disabled ? 0.6 : 1,
                    })}
                  >
                    <Box
                      flexDirection="row"
                      alignItems="center"
                      paddingVertical="s"
                      paddingHorizontal="m"
                      borderRadius="s"
                      gap="m"
                    >
                      {item.icon && (
                        <Text
                          variant="body"
                          color={item.color || "popoverForeground"}
                          style={{ fontSize: 18 }}
                        >
                          {item.icon}
                        </Text>
                      )}
                      <Text variant="body" color={item.color || "popoverForeground"}>
                        {item.label}
                      </Text>
                    </Box>
                  </Pressable>
                ))}
              </Box>
            </Box>
          </Animated.View>
        </Pressable>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
  },
  menu: {
    position: "absolute",
  },
});
