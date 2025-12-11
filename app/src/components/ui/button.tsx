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

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost";

interface ButtonProps extends RestyleProps {
  onPress: () => void;
  label: string;
  variant?: ButtonVariant;
  isLoading?: boolean;
  disabled?: boolean;
  block?: boolean;
}

export const Button = ({
  onPress,
  label,
  variant = "primary",
  isLoading = false,
  disabled = false,
  block = false,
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
          borderWidth: 1,
          borderColor: "border",
          textColor: "foreground",
        };
      case "secondary":
        return {
          backgroundColor: "secondary",
          borderWidth: 0,
          borderColor: "transparent",
          textColor: "secondaryForeground",
        };
      case "ghost":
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
          borderWidth: 0,
          borderColor: "transparent",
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
      style={({ pressed }) => ({
        opacity: pressed || disabled ? 0.6 : 1,
        alignSelf: block ? "stretch" : "flex-start",
      })}
    >
      <Box
        {...props}
        backgroundColor={bg}
        borderWidth={borderWidth}
        borderColor={borderColor}
        borderRadius="m"
        paddingVertical="m"
        paddingHorizontal="xl"
        justifyContent="center"
        alignItems="center"
        flexDirection="row"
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
