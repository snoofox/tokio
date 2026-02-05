import React from "react";
import { Pressable, ActivityIndicator } from "react-native";
import {
  useRestyle,
  spacing,
  border,
  backgroundColor,
  SpacingProps,
  BorderProps,
  BackgroundColorProps,
  useTheme,
  composeRestyleFunctions,
} from "@shopify/restyle";
import { Box, Text } from "./primitives";
import { Theme } from "@/theme";

type ThemeColor = keyof Theme["colors"];

type RestyleProps = SpacingProps<Theme> &
  BorderProps<Theme> &
  BackgroundColorProps<Theme>;

const restyleFunctions = composeRestyleFunctions<Theme, RestyleProps>([
  spacing,
  border,
  backgroundColor,
]);

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "unstyled";

interface ButtonProps extends RestyleProps {
  onPress: () => void;
  label: string;
  variant?: ButtonVariant;
  isLoading?: boolean;
  disabled?: boolean;
  block?: boolean;
  accessibilityRole?: "button" | "link";
  accessibilityLabel?: string;
}

export const Button = ({
  onPress,
  label,
  variant = "primary",
  isLoading = false,
  disabled = false,
  block = false,
  accessibilityRole = "button",
  accessibilityLabel,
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
          backgroundColor: "transparent",
          borderWidth: 3,
          borderColor: "border",
          textColor: "foreground",
        };
      case "secondary":
        return {
          backgroundColor: "secondary",
          borderWidth: 3,
          borderColor: "border",
          textColor: "secondaryForeground",
        };
      case "ghost":
        return {
          backgroundColor: "transparent",
          borderWidth: 0,
          borderColor: "transparent",
          textColor: "foreground",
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
          borderWidth: 3,
          borderColor: "border",
          textColor: "primaryForeground",
        };
    }
  };

  const {
    backgroundColor: bg,
    borderWidth,
    borderColor,
    textColor,
  } = getVariantStyles();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || isLoading}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel || label}
      style={({ pressed }) => ({
        opacity: pressed || disabled ? 0.6 : 1,
        alignSelf: block ? "stretch" : "flex-start",
        transform:
          pressed && !disabled && variant !== "unstyled"
            ? [{ translateY: 2 }, { translateX: 2 }]
            : [],
      })}
    >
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
        style={
          variant === "unstyled"
            ? {}
            : {
              shadowColor: theme.colors.shadow,
              shadowOffset: { width: 4, height: 4 },
              shadowOpacity: 1,
              shadowRadius: 0,
              elevation: 4,
            }
        }
      >
        {isLoading ? (
          <ActivityIndicator color={theme.colors[textColor]} />
        ) : (
          <Text variant="buttonLabel" color={textColor}>
            {label}
          </Text>
        )}
      </Box>
    </Pressable>
  );
};
