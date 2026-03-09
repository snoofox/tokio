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
        <Text variant="body" fontWeight="700" marginBottom="s">
          {label}
        </Text>
      )}
      <DropdownMenu
        trigger={
          <Box position="relative" marginBottom="s" marginRight="s">
            <Box
              position="absolute"
              top={4}
              left={4}
              right={-4}
              bottom={-4}
              backgroundColor="shadow"
              borderRadius="s"
            />
            <Box
              flexDirection="row"
              alignItems="center"
              justifyContent="space-between"
              borderWidth={2}
              borderColor="border"
              borderRadius="s"
              backgroundColor="card"
              paddingVertical="m"
              paddingHorizontal="m"
            >
              <Text
                variant="body"
                fontWeight="600"
                color={selectedOption ? "foreground" : "mutedForeground"}
              >
                {selectedOption ? selectedOption.label : placeholder}
              </Text>
              <Ionicons name="chevron-down" size={20} color={theme.colors.mutedForeground} />
            </Box>
          </Box>
        }
        items={dropdownItems}
      />
    </Box>
  );
};
