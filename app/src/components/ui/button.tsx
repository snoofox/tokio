import React from "react";
import { Pressable, ActivityIndicator, StyleProp, ViewStyle } from "react-native";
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
  onPress?: () => void;
  label: string;
  variant?: ButtonVariant;
  isLoading?: boolean;
  disabled?: boolean;
  block?: boolean;
  style?: StyleProp<ViewStyle>;
  leftIcon?: React.ReactNode;
  testID?: string;
}

export const Button = React.forwardRef<React.ElementRef<typeof Pressable>, ButtonProps>(
  (
    {
      onPress,
      label,
      variant = "primary",
      isLoading = false,
      disabled = false,
      block = false,
      style,
      leftIcon,
      testID,
      ...rest
    },
    ref,
  ) => {
    const theme = useTheme<Theme>();

    const props = useRestyle(restyleFunctions, rest);

    const getVariantStyles = (): {
      backgroundColor: ThemeColor;
      borderColor: ThemeColor;
      textColor: ThemeColor;
    } => {
      switch (variant) {
        case "outline":
          return {
            backgroundColor: "transparent",
            borderColor: "muted",
            textColor: "foreground",
          };
        case "secondary":
          return {
            backgroundColor: "secondary",
            borderColor: "secondary",
            textColor: "secondaryForeground",
          };
        case "ghost":
          return {
            backgroundColor: "transparent",
            borderColor: "transparent",
            textColor: "foreground",
          };
        case "link":
          return {
            backgroundColor: "transparent",
            borderColor: "transparent",
            textColor: "primary",
          };
        case "unstyled":
          return {
            backgroundColor: "transparent",
            borderColor: "transparent",
            textColor: "foreground",
          };
        case "primary":
        default:
          return {
            backgroundColor: "primary",
            borderColor: "primary",
            textColor: "primaryForeground",
          };
      }
    };

    const { backgroundColor: bg, borderColor, textColor } = getVariantStyles();

    if (variant === "link") {
      return (
        <Pressable onPress={onPress} disabled={disabled || isLoading} testID={testID}>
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
        ref={ref}
        onPress={onPress}
        disabled={disabled || isLoading}
        testID={testID}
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
          },
          style,
        ]}
      >
        {({ pressed }) => (
          <Box
            {...props}
            backgroundColor={bg}
            borderWidth={variant === "outline" ? 1 : 0}
            borderColor={variant === "outline" ? borderColor : "transparent"}
            borderRadius="m"
            paddingVertical="m"
            paddingHorizontal="xl"
            justifyContent="center"
            alignItems="center"
            flexDirection="row"
            style={{
              opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
            }}
          >
            {isLoading ? (
              <ActivityIndicator color={theme.colors[textColor]} />
            ) : (
              <>
                {leftIcon && <Box marginRight="s">{leftIcon}</Box>}
                <Text variant="buttonLabel" color={textColor}>
                  {label}
                </Text>
              </>
            )}
          </Box>
        )}
      </Pressable>
    );
  },
);
Button.displayName = "Button";
