import React from "react";
import { Box, Text } from "./primitives";
import { DropdownMenu } from "./dropdown-menu";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";

interface SelectOption {
  label: string;
  value: string;
}

interface SelectProps {
  label?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  marginBottom?: keyof Theme["spacing"];
}

export const Select = ({
  label,
  value,
  onValueChange,
  options,
  placeholder = "Select an option",
  marginBottom,
}: SelectProps) => {
  const theme = useTheme<Theme>();
  const selectedOption = options.find((opt) => opt.value === value);

  const dropdownItems = options.map((opt) => ({
    label: opt.label,
    onPress: () => onValueChange(opt.value),
  }));

  return (
    <Box marginBottom={marginBottom}>
      {label && (
        <Text variant="body" fontWeight="600" marginBottom="s" fontSize={13}>
          {label}
        </Text>
      )}
      <DropdownMenu
        trigger={
          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="space-between"
            borderWidth={1}
            borderColor="muted"
            borderRadius="m"
            backgroundColor="card"
            paddingVertical="m"
            paddingHorizontal="m"
          >
            <Text
              variant="body"
              fontWeight="500"
              color={selectedOption ? "foreground" : "mutedForeground"}
            >
              {selectedOption ? selectedOption.label : placeholder}
            </Text>
            <Ionicons name="chevron-down" size={18} color={theme.colors.mutedForeground} />
          </Box>
        }
        items={dropdownItems}
      />
    </Box>
  );
};
