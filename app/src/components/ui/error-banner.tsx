import React, { useEffect, useState } from "react";
import { TouchableOpacity } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
} from "react-native-reanimated";
import { MaterialIcons } from "@expo/vector-icons";
import { Box, Text } from "./primitives";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";

interface ErrorBannerProps {
  message: string;
  onDismiss?: () => void;
  visible: boolean;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({ message, onDismiss, visible }) => {
  const theme = useTheme<Theme>();
  const opacity = useSharedValue(0);
  const [shouldRender, setShouldRender] = useState(visible);

  if (visible && !shouldRender) {
    setShouldRender(true);
  }

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: 300 });
    } else {
      opacity.value = withTiming(0, { duration: 300 }, (finished) => {
        if (finished) {
          runOnJS(setShouldRender)(false);
        }
      });
    }
  }, [visible, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  if (!shouldRender && !visible) return null;

  return (
    <Animated.View style={animatedStyle}>
      <Box
        backgroundColor="destructive"
        borderRadius="m"
        padding="m"
        flexDirection="row"
        alignItems="center"
        marginHorizontal="m"
        marginTop="s"
      >
        <MaterialIcons name="error-outline" size={24} color={theme.colors.destructiveForeground} />
        <Text variant="body" color="destructiveForeground" flex={1} paddingLeft="s">
          {message}
        </Text>
        {onDismiss && (
          <TouchableOpacity onPress={onDismiss}>
            <MaterialIcons name="close" size={20} color={theme.colors.destructiveForeground} />
          </TouchableOpacity>
        )}
      </Box>
    </Animated.View>
  );
};
