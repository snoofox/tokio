import React, { memo, forwardRef } from "react";
import { TouchableOpacity, TouchableOpacityProps } from "react-native";
import { Image } from "expo-image";
import { Box, Text } from "@/components/ui/primitives";
import getCurrencySymbol from "@/utils/symbol";

interface ProductCardProps extends TouchableOpacityProps {
  id: string;
  image?: string | null;
  title: string;
  price: string | number;
  currency: string;
  overlay?: React.ReactNode;
}

export const ProductCard = memo(
  forwardRef<React.ElementRef<typeof TouchableOpacity>, ProductCardProps>(
    ({ id, image, title, price, currency, overlay, ...props }, ref) => (
      <TouchableOpacity ref={ref} activeOpacity={0.8} {...props}>
        <Box borderRadius="m" padding="none" overflow="hidden" backgroundColor="card">
          <Box
            width="100%"
            backgroundColor="muted"
            position="relative"
            style={{ aspectRatio: 0.75 }}
          >
            {image && (
              <Image
                source={image}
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
          </Box>
        </Box>
      </TouchableOpacity>
    ),
  ),
);
ProductCard.displayName = "ProductCard";
