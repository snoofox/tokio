import React from "react";
import { Pressable, ActivityIndicator, StyleProp, ViewStyle } from "react-native";
import * as Haptics from "expo-haptics";
import {
  useRestyle,
  spacing,
  border,
  backgroundColor,
  layout,
  SpacingProps,
  BorderProps,
  BackgroundColorProps,
  LayoutProps,
  useTheme,
  composeRestyleFunctions,
} from "@shopify/restyle";
import { Box, Text } from "./primitives";
import { Theme } from "@/theme";

type ThemeColor = keyof Theme["colors"];

type RestyleProps = SpacingProps<Theme> &
  BorderProps<Theme> &
  BackgroundColorProps<Theme> &
  LayoutProps<Theme>;

const restyleFunctions = composeRestyleFunctions<Theme, RestyleProps>([
  spacing,
  border,
  backgroundColor,
  layout,
]);

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "link" | "unstyled";

interface ButtonProps extends RestyleProps {
  onPress: () => void;
  label: string;
  variant?: ButtonVariant;
  isLoading?: boolean;
  disabled?: boolean;
  block?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const Button = ({
  onPress,
  label,
  variant = "primary",
  isLoading = false,
  disabled = false,
  block = false,
  style,
  ...rest
}: ButtonProps) => {
  const theme = useTheme<Theme>();

  const props = useRestyle(restyleFunctions, rest);

  const getVariantStyles = (): {
    backgroundColor: ThemeColor;
    borderWidth: number;
    borderColor: ThemeColor;
    textColor: ThemeColor;
  } => {
    switch (variant) {
      case "outline":
        return {
          backgroundColor: "muted",
          borderWidth: 2,
          borderColor: "border",
          textColor: "foreground",
        };
      case "secondary":
        return {
          backgroundColor: "secondary",
          borderWidth: 2,
          borderColor: "border",
          textColor: "secondaryForeground",
        };
      case "ghost":
        return {
          backgroundColor: "muted",
          borderWidth: 0,
          borderColor: "transparent",
          textColor: "foreground",
        };
      case "link":
        return {
          backgroundColor: "transparent",
          borderWidth: 0,
          borderColor: "transparent",
          textColor: "primary",
        };
      case "unstyled":
        return {
          backgroundColor: "transparent",
          borderWidth: 0,
          borderColor: "transparent",
          textColor: "foreground",
        };
      case "primary":
      default:
        return {
          backgroundColor: "primary",
          borderWidth: 2,
          borderColor: "border",
          textColor: "primaryForeground",
        };
    }
  };

  const { backgroundColor: bg, borderWidth, borderColor, textColor } = getVariantStyles();

  if (variant === "link") {
    return (
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onPress();
        }}
        disabled={disabled || isLoading}
      >
        {isLoading ? (
          <ActivityIndicator color={theme.colors[textColor]} />
        ) : (
          <Text variant="buttonLabel" color={textColor}>
            {label}
          </Text>
        )}
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || isLoading}
      android_ripple={
        variant === "unstyled"
          ? null
          : {
              color: theme.colors.muted,
              borderless: false,
            }
      }
      style={() => [
        {
          alignSelf: block ? "stretch" : "flex-start",
          marginBottom: variant === "unstyled" ? 0 : 4,
          marginRight: variant === "unstyled" ? 0 : 4,
        },
        style,
      ]}
    >
      {({ pressed }) => (
        <Box position="relative">
          {variant !== "unstyled" && (
            <Box
              position="absolute"
              top={4}
              left={4}
              right={-4}
              bottom={-4}
              backgroundColor="shadow"
              borderRadius="s"
            />
          )}
          <Box
            {...props}
            backgroundColor={bg}
            borderWidth={borderWidth}
            borderColor={borderColor}
            borderRadius="s"
            paddingVertical="m"
            paddingHorizontal="xl"
            justifyContent="center"
            alignItems="center"
            flexDirection="row"
            style={{
              transform:
                pressed && !disabled && variant !== "unstyled"
                  ? [{ translateY: 2 }, { translateX: 2 }]
                  : [],
              opacity: disabled ? 0.6 : 1,
            }}
          >
            {isLoading ? (
              <ActivityIndicator color={theme.colors[textColor]} />
            ) : (
              <Text variant="buttonLabel" color={textColor}>
                {label}
              </Text>
            )}
          </Box>
        </Box>
      )}
    </Pressable>
  );
};
