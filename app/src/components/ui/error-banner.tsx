import React from "react";
import { TouchableOpacity, Animated } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { Box, Text } from "./primitives";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";

interface ErrorBannerProps {
  message: string;
  onDismiss?: () => void;
  visible: boolean;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({
  message,
  onDismiss,
  visible,
}) => {
  const theme = useTheme<Theme>();
  const opacity = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [visible, opacity]);

  if (!visible) return null;

  return (
    <Animated.View style={{ opacity }}>
      <Box
        backgroundColor="destructive"
        borderRadius="m"
        padding="m"
        flexDirection="row"
        alignItems="center"
        marginHorizontal="m"
        marginTop="s"
      >
        <MaterialIcons
          name="error-outline"
          size={24}
          color={theme.colors.destructiveForeground}
        />
        <Text
          variant="body"
          color="destructiveForeground"
          flex={1}
          paddingLeft="s"
        >
          {message}
        </Text>
        {onDismiss && (
          <TouchableOpacity onPress={onDismiss}>
            <MaterialIcons
              name="close"
              size={20}
              color={theme.colors.destructiveForeground}
            />
          </TouchableOpacity>
        )}
      </Box>
    </Animated.View>
  );
};
