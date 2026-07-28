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
  error?: string[];
}

export const Input = ({ label, error, onFocus, onBlur, testID, ...rest }: InputProps) => {
  const theme = useTheme<Theme>();
  const [isFocused, setIsFocused] = useState(false);

  const props = useRestyle(restyleFunctions, rest);

  return (
    <Box {...props}>
      {label && (
        <Text variant="bodySemiBold" marginBottom="s" fontSize={13}>
          {label}
        </Text>
      )}

      <Box
        borderWidth={1}
        borderColor={error ? "destructive" : isFocused ? "primary" : "muted"}
        borderRadius="m"
        backgroundColor="input"
        paddingHorizontal="m"
        height={48}
        justifyContent="center"
        marginBottom="xs"
      >
        <TextInput
          {...rest}
          testID={testID}
          placeholderTextColor={theme.colors.mutedForeground}
          cursorColor={theme.colors.primary}
          selectionColor={theme.colors.primary}
          selectionHandleColor={theme.colors.primary}
          style={[
            styles.input,
            {
              color: theme.colors.foreground,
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

      {error?.map((msg, i) => (
        <Text
          key={i}
          variant="caption"
          color="destructive"
          marginTop={i === 0 ? "xs" : "s"}
          fontSize={12}
        >
          {msg}
        </Text>
      ))}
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
    textAlignVertical: "center",
  },
});
