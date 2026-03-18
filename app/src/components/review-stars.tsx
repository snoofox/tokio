import React, { memo, useState } from "react";
import { TouchableOpacity } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Box } from "@/components/ui/primitives";
import { Theme } from "@/theme";

interface StarRatingProps {
  rating: number;
  size?: number;
  onRate?: (rating: number) => void;
  readonly?: boolean;
}

const StarRating = memo(({ rating, size = 24, onRate, readonly = false }: StarRatingProps) => {
  const theme = useTheme<Theme>();
  const [hovered, setHovered] = useState(0);
  const active = hovered || rating;

  return (
    <Box flexDirection="row" gap="xs">
      {[1, 2, 3, 4, 5].map((star) => (
        <TouchableOpacity
          key={star}
          disabled={readonly || !onRate}
          onPress={() => onRate?.(star)}
          onPressIn={() => !readonly && setHovered(star)}
          onPressOut={() => setHovered(0)}
          activeOpacity={0.6}
          hitSlop={4}
        >
          <MaterialIcons
            name={star <= active ? "star" : "star-border"}
            size={size}
            color={star <= active ? theme.colors.secondary : theme.colors.border}
          />
        </TouchableOpacity>
      ))}
    </Box>
  );
});

StarRating.displayName = "StarRating";
export default StarRating;
