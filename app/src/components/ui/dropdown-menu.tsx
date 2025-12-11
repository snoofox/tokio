import React, { useState, useRef } from "react";
import { Modal, Pressable, StyleSheet, Animated } from "react-native";
import { useEffect } from "react";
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
  const scale = useRef(new Animated.Value(0)).current;
  const triggerRef = useRef<any>(null);

  useEffect(() => {
    Animated.timing(scale, {
      toValue: visible ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [visible, scale]);

  const open = () => {
    triggerRef.current?.measure(
      (
        _x: number,
        _y: number,
        w: number,
        h: number,
        px: number,
        py: number,
      ) => {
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
                transform: [{ scale }],
              },
            ]}
          >
            <Box
              backgroundColor="popover"
              borderRadius="m"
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
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
});
