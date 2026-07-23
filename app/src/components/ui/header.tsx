import React from "react";
import { TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Theme } from "@/theme";
import { Box, Text } from "./primitives";
import { useLayout } from "@/hooks/use-layout";

interface ScreenHeaderProps {
  title?: string;
  subtitle?: string;
  rightElement?: React.ReactNode;
  showBackButton?: boolean;
}

export const ScreenHeader = ({
  title,
  subtitle,
  rightElement,
  showBackButton,
}: ScreenHeaderProps) => {
  const router = useRouter();
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const { isDesktop } = useLayout();

  return (
    <Box
      backgroundColor="background"
      style={{ paddingTop: insets.top + 16 }}
      paddingBottom="m"
      paddingHorizontal="m"
      flexDirection="row"
      justifyContent="space-between"
      alignItems="center"
    >
      <Box flexDirection="row" alignItems="center" flex={1}>
        {showBackButton && !isDesktop && (
          <TouchableOpacity
            testID="back-button"
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={{ marginRight: 12 }}
          >
            <MaterialIcons name="arrow-back" size={22} color={theme.colors.foreground} />
          </TouchableOpacity>
        )}

        {title && (
          <Box>
            <Text variant="subheader" letterSpacing={-1}>
              {title}
            </Text>
            {subtitle && (
              <Text variant="caption" color="mutedForeground" marginTop="s">
                {subtitle}
              </Text>
            )}
          </Box>
        )}
      </Box>

      {rightElement && <Box marginLeft="m">{rightElement}</Box>}
    </Box>
  );
};
