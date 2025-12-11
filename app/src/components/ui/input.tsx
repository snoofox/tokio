import React, { useState } from "react";
import { TextInput, TextInputProps, StyleSheet } from "react-native";
import {
  useRestyle,
  spacing,
  layout,
  SpacingProps,
  LayoutProps,
  useTheme,
  composeRestyleFunctions,
} from "@shopify/restyle";
import { Box, Text } from "./primitives";
import { Theme } from "@/theme";

type RestyleProps = SpacingProps<Theme> & LayoutProps<Theme>;

const restyleFunctions = composeRestyleFunctions<Theme, RestyleProps>([
  spacing,
  layout,
]);

interface InputProps extends RestyleProps, Omit<TextInputProps, "style"> {
  label?: string;
  error?: string;
}

export const Input = ({
  label,
  error,
  onFocus,
  onBlur,
  ...rest
}: InputProps) => {
  const theme = useTheme<Theme>();
  const [isFocused, setIsFocused] = useState(false);

  const props = useRestyle(restyleFunctions, rest);

  const getBorderColor = () => {
    if (error) return "primary";
    if (isFocused) return "primary";
    return "border";
  };

  return (
    <Box {...props}>
      {/* Label */}
      {label && (
        <Text variant="body" marginBottom="s" fontWeight="600">
          {label}
        </Text>
      )}

      {/* Input Container */}
      <Box
        borderWidth={1}
        borderColor={getBorderColor()}
        borderRadius="s"
        backgroundColor="mainBackground"
        paddingHorizontal="m"
        height={48}
        justifyContent="center"
      >
        <TextInput
          {...rest}
          placeholderTextColor={theme.colors.secondaryText}
          style={[styles.input, { color: theme.colors.mainText }]}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
        />
      </Box>

      {error && (
        <Text variant="caption" color="primary" marginTop="s">
          {error}
        </Text>
      )}
    </Box>
  );
};

const styles = StyleSheet.create({
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 0,
    outlineWidth: 0,
  },
});
