import React, { useState, useRef, useEffect } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from "react-native-reanimated";
import { Box, Text } from "./primitives";
import { useTheme } from "@shopify/restyle";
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
  const theme = useTheme<Theme>();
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
                width: layout.w,
              },
              animatedStyle,
            ]}
          >
            <Box position="relative" marginRight="s">
              <Box
                position="absolute"
                top={4}
                left={4}
                right={-4}
                bottom={-4}
                backgroundColor="shadow"
                borderRadius="s"
              />
              <Box
                backgroundColor="popover"
                borderRadius="s"
                borderWidth={2}
                borderColor="border"
                overflow="hidden"
              >
                {items.map((item, idx) => (
                  <React.Fragment key={idx}>
                    <Pressable
                      onPress={() => handleItemPress(item)}
                      disabled={item.disabled}
                      style={({ pressed }) => ({
                        backgroundColor: pressed ? theme.colors.muted : "transparent",
                      })}
                    >
                      <Box
                        flexDirection="row"
                        alignItems="center"
                        paddingVertical="m"
                        paddingHorizontal="m"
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
                        <Text
                          variant="body"
                          fontWeight="600"
                          color={item.color || "popoverForeground"}
                        >
                          {item.label}
                        </Text>
                      </Box>
                    </Pressable>
                    {idx < items.length - 1 && (
                      <Box height={1} backgroundColor="border" opacity={0.5} />
                    )}
                  </React.Fragment>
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
