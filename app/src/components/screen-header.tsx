import React from "react";
import { TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Theme } from "@/theme";
import { Box, Text } from "./ui/primitives";

interface ScreenHeaderProps {
  title?: string;
  rightElement?: React.ReactNode;
  showBackButton?: boolean;
}

export const ScreenHeader = ({ title, rightElement, showBackButton }: ScreenHeaderProps) => {
  const router = useRouter();
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();

  return (
    <Box
      backgroundColor="background"
      style={{ paddingTop: insets.top + 10 }}
      paddingBottom="s"
      paddingHorizontal="m"
      flexDirection="row"
      justifyContent="space-between"
      alignItems="center"
    >
      <Box flexDirection="row" alignItems="center" flex={1}>
        {showBackButton && (
          <TouchableOpacity
            onPress={() => router.back()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={{ marginRight: 12 }}
          >
            <MaterialIcons name="arrow-back" size={28} color={theme.colors.foreground} />
          </TouchableOpacity>
        )}

        {title && (
          <Box>
            <Text variant="subheader" letterSpacing={-1}>
              {title}
            </Text>
            <Box
              width={40}
              height={4}
              backgroundColor="secondary"
              marginTop="xs"
              borderRadius="full"
            />
          </Box>
        )}
      </Box>

      {rightElement && <Box marginLeft="m">{rightElement}</Box>}
    </Box>
  );
};
