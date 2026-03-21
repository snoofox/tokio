import React, { memo } from "react";
import { TouchableOpacity } from "react-native";
import { Image } from "expo-image";
import { Box, Text } from "./ui/primitives";
import { Card } from "./ui/card";
import { IMAGE_CDN } from "@/utils/cfg";

const getCurrencySymbol = (currency: string) => {
  switch (currency) {
    case "INR":
      return "₹";
    case "USD":
      return "$";
    case "EUR":
      return "€";
    case "GBP":
      return "£";
    case "JPY":
      return "¥";
    default:
      return currency;
  }
};

interface ProductCardProps {
  id: string;
  image?: string | null;
  title: string;
  price: string | number;
  currency: string;
  subtitle?: string;
  onPress: () => void;
  overlay?: React.ReactNode;
}

export const ProductCard = memo(
  ({ id, image, title, price, currency, subtitle, onPress, overlay }: ProductCardProps) => (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8}>
      <Card variant="flat" padding="none" overflow="hidden" backgroundColor="card">
        <Box width="100%" backgroundColor="muted" position="relative" style={{ aspectRatio: 0.75 }}>
          {image && (
            <Image
              source={image.startsWith("http") ? image : `${IMAGE_CDN}${image}`}
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
              transition={200}
              recyclingKey={id}
            />
          )}
          {price !== "" && price !== undefined && (
            <Box
              position="absolute"
              bottom={8}
              right={8}
              backgroundColor="background"
              paddingHorizontal="s"
              paddingVertical="xs"
              borderRadius="s"
            >
              <Text variant="captionExtraBold" fontSize={12}>
                {getCurrencySymbol(currency)} {price}
              </Text>
            </Box>
          )}
          {overlay}
        </Box>
        <Box padding="m">
          <Text variant="bodyBold" marginBottom="xs" numberOfLines={2}>
            {title}
          </Text>
          {subtitle && (
            <Text variant="captionSemiBold" color="mutedForeground" numberOfLines={1}>
              {subtitle}
            </Text>
          )}
        </Box>
      </Card>
    </TouchableOpacity>
  ),
);
ProductCard.displayName = "ProductCard";
