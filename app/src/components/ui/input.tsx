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

const restyleFunctions = composeRestyleFunctions<Theme, RestyleProps>([spacing, layout]);

interface InputProps extends RestyleProps, Omit<TextInputProps, "style"> {
  label?: string;
  error?: string;
}

export const Input = ({ label, error, onFocus, onBlur, ...rest }: InputProps) => {
  const theme = useTheme<Theme>();
  const [isFocused, setIsFocused] = useState(false);

  const props = useRestyle(restyleFunctions, rest);

  const getBorderColor = () => {
    if (error) return "destructive";
    if (isFocused) return "ring";
    return "border";
  };

  return (
    <Box {...props}>
      {/* Label */}
      {label && (
        <Text variant="body" marginBottom="s" fontWeight="700">
          {label}
        </Text>
      )}

      {/* Input Container */}
      <Box position="relative" marginBottom="s" marginRight="s">
        {/* Shadow */}
        <Box
          position="absolute"
          top={3}
          left={3}
          right={-3}
          bottom={-3}
          backgroundColor={error ? "destructive" : isFocused ? "ring" : "shadow"}
          borderRadius="s"
        />
        <Box
          borderWidth={2}
          borderColor={getBorderColor()}
          borderRadius="s"
          backgroundColor="input"
          paddingHorizontal="m"
          height={52}
          justifyContent="center"
        >
          <TextInput
            {...rest}
            placeholderTextColor={theme.colors.mutedForeground}
            cursorColor={theme.colors.primary}
            selectionColor={theme.colors.primary}
            selectionHandleColor={theme.colors.primary}
            style={[
              styles.input,
              {
                color: theme.colors.foreground,
                fontWeight: "500",
                fontFamily: "Poppins_500Medium",
              },
            ]}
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
      </Box>

      {error && (
        <Text variant="caption" color="destructive" marginTop="s" fontWeight="600">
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
    includeFontPadding: false,
    textAlignVertical: "bottom",
  },
});
