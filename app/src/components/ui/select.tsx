import React from "react";
import { Box, Text } from "./primitives";
import { DropdownMenu } from "./dropdown-menu";
import { Ionicons } from "@expo/vector-icons";
import {
  useRestyle,
  spacing,
  layout,
  SpacingProps,
  LayoutProps,
  composeRestyleFunctions,
  useTheme,
} from "@shopify/restyle";
import { Theme } from "@/theme";

interface SelectOption {
  label: string;
  value: string;
}

type RestyleProps = SpacingProps<Theme> & LayoutProps<Theme>;
const restyleFunctions = composeRestyleFunctions<Theme, RestyleProps>([spacing, layout]);

interface SelectProps extends RestyleProps {
  label?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  error?: string[];
  testID?: string;
}

export const Select = ({
  label,
  value,
  onValueChange,
  options,
  placeholder = "Select an option",
  error,
  testID,
  ...rest
}: SelectProps) => {
  const theme = useTheme<Theme>();
  const selectedOption = options.find((opt) => opt.value === value);
  const props = useRestyle(restyleFunctions, rest);

  const dropdownItems = options.map((opt) => ({
    label: opt.label,
    onPress: () => onValueChange(opt.value),
  }));

  return (
    <Box {...props} testID={testID}>
      {label && (
        <Text variant="bodySemiBold" marginBottom="s" fontSize={13}>
          {label}
        </Text>
      )}
      <Box
        borderWidth={1}
        borderColor={error ? "destructive" : "muted"}
        borderRadius="m"
        backgroundColor="card"
        paddingHorizontal="m"
        height={48}
        justifyContent="center"
        marginBottom="xs"
      >
        <DropdownMenu
          trigger={
            <Box flexDirection="row" alignItems="center" justifyContent="space-between">
              <Text variant="bodyMedium" color={selectedOption ? "foreground" : "mutedForeground"}>
                {selectedOption ? selectedOption.label : placeholder}
              </Text>
              <Ionicons name="chevron-down" size={18} color={theme.colors.mutedForeground} />
            </Box>
          }
          items={dropdownItems}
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
