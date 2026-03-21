import React, { useState, useCallback } from "react";
import { Pressable, StyleSheet } from "react-native";
import { useTheme } from "@shopify/restyle";
import { Dialog } from "./dialog";
import { Box, Text } from "./primitives";
import { Theme } from "@/theme";

interface AlertButton {
  text: string;
  onPress?: () => void;
  style?: "default" | "cancel" | "destructive";
}

interface AlertConfig {
  title: string;
  message?: string;
  buttons?: AlertButton[];
}

type Listener = (config: AlertConfig | null) => void;

let listener: Listener | null = null;

export function showAlert(title: string, message?: string, buttons?: AlertButton[]) {
  listener?.({ title, message, buttons });
}

export function hideAlert() {
  listener?.(null);
}

export function AlertRoot() {
  const theme = useTheme<Theme>();
  const [config, setConfig] = useState<AlertConfig | null>(null);

  const handleClose = useCallback(() => setConfig(null), []);

  React.useEffect(() => {
    listener = setConfig;
    return () => {
      listener = null;
    };
  }, []);

  if (!config) return null;

  const buttons = config.buttons?.length ? config.buttons : [{ text: "OK", onPress: handleClose }];

  return (
    <Dialog visible onClose={handleClose} title={config.title} dismissable={false}>
      {config.message && (
        <Text variant="body" color="mutedForeground" lineHeight={22}>
          {config.message}
        </Text>
      )}
      <Box
        flexDirection={buttons.length <= 2 ? "row" : "column"}
        justifyContent="flex-end"
        gap="s"
        marginTop={config.message ? "l" : "m"}
      >
        {buttons.map((btn, i) => (
          <Pressable
            key={i}
            onPress={() => {
              handleClose();
              btn.onPress?.();
            }}
            style={({ pressed }) => [
              styles.btn,
              { flex: buttons.length <= 2 ? 1 : 0 },
              btn.style === "destructive" && { backgroundColor: theme.colors.destructive },
              btn.style === "cancel" && {
                backgroundColor: theme.colors.muted,
              },
              btn.style !== "destructive" &&
                btn.style !== "cancel" &&
                pressed && { backgroundColor: theme.colors.accent },
            ]}
          >
            <Text
              variant="bodySemiBold"
              textAlign="center"
              color={
                btn.style === "destructive"
                  ? "destructiveForeground"
                  : btn.style === "cancel"
                    ? "mutedForeground"
                    : "primary"
              }
            >
              {btn.text}
            </Text>
          </Pressable>
        ))}
      </Box>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
});
