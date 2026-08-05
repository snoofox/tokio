import React, { memo, forwardRef } from "react";
import { TouchableOpacity, TouchableOpacityProps } from "react-native";
import { Image } from "expo-image";
import { Box, Text } from "@/components/ui/primitives";
import getCurrencySymbol from "@/utils/symbol";
import { optImg } from "@/utils/image";

interface ProductCardProps extends TouchableOpacityProps {
  id: string;
  image?: string | null;
  title: string;
  price: string | number;
  currency: string;
  brand?: string;
  overlay?: React.ReactNode;
}

export const ProductCard = memo(
  forwardRef<React.ElementRef<typeof TouchableOpacity>, ProductCardProps>(
    ({ id, image, title, price, currency, brand, overlay, ...props }, ref) => {
      const src = optImg(image, 400);

      return (
        <TouchableOpacity ref={ref} activeOpacity={0.8} {...props}>
          <Box padding="none" overflow="hidden" backgroundColor="transparent">
            <Box
              width="100%"
              backgroundColor="muted"
              position="relative"
              style={{ aspectRatio: 0.75 }}
            >
              {src && (
                <Image
                  source={src}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                  transition={200}
                  recyclingKey={id}
                />
              )}
              {overlay}
            </Box>

            <Box paddingVertical="s" paddingHorizontal="xs">
              {brand && (
                <Text
                  variant="captionSemiBold"
                  color="mutedForeground"
                  textTransform="uppercase"
                  fontSize={11}
                  marginBottom="xs"
                  style={{ letterSpacing: 0.5 }}
                >
                  {brand}
                </Text>
              )}
              <Text variant="body" fontSize={14} marginBottom="xs" numberOfLines={1}>
                {title}
              </Text>
              {price !== "" && price !== undefined && (
                <Text variant="bodyBold" fontSize={14}>
                  {getCurrencySymbol(currency)} {price}
                </Text>
              )}
            </Box>
          </Box>
        </TouchableOpacity>
      );
    },
  ),
);
ProductCard.displayName = "ProductCard";
