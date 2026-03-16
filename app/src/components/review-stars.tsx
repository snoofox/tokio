import React, { memo } from "react";
import { TouchableOpacity } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";

interface StarRatingProps {
  rating: number;
  size?: number;
  onRate?: (rating: number) => void;
  readonly?: boolean;
}

const StarRating = memo(({ rating, size = 24, onRate, readonly = false }: StarRatingProps) => {
  const theme = useTheme<Theme>();

  return (
    <Box flexDirection="row" gap="xs">
      {[1, 2, 3, 4, 5].map((star) => (
        <TouchableOpacity
          key={star}
          disabled={readonly || !onRate}
          onPress={() => onRate?.(star)}
          activeOpacity={0.7}
        >
          <MaterialIcons
            name={star <= rating ? "star" : "star-outline"}
            size={size}
            color={star <= rating ? "#F59E0B" : theme.colors.mutedForeground}
          />
        </TouchableOpacity>
      ))}
    </Box>
  );
});
StarRating.displayName = "StarRating";
export default StarRating;
