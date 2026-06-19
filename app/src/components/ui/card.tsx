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
  brand?: string;
  overlay?: React.ReactNode;
}

export const ProductCard = memo(
  forwardRef<React.ElementRef<typeof TouchableOpacity>, ProductCardProps>(
    ({ id, image, title, price, currency, brand, overlay, ...props }, ref) => {
      return (
        <TouchableOpacity ref={ref} activeOpacity={0.8} {...props}>
          <Box
            borderRadius="m"
            padding="none"
            overflow="hidden"
            backgroundColor="card"
            borderWidth={1}
            borderColor="border"
          >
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

              {/* Price Bubble */}
              {price !== "" && price !== undefined && (
                <Box
                  position="absolute"
                  bottom={8}
                  right={8}
                  backgroundColor="background"
                  paddingHorizontal="s"
                  paddingVertical="xs"
                  borderRadius="s"
                  borderWidth={1}
                  borderColor="border"
                >
                  <Text variant="captionExtraBold" fontSize={12}>
                    {getCurrencySymbol(currency)} {price}
                  </Text>
                </Box>
              )}
              {overlay}
            </Box>

            <Box padding="m">
              {brand && (
                <Text
                  variant="captionSemiBold"
                  color="mutedForeground"
                  textTransform="uppercase"
                  fontSize={11}
                  marginBottom="xs"
                >
                  {brand}
                </Text>
              )}
              <Text variant="bodyBold" marginBottom="xs" numberOfLines={2}>
                {title}
              </Text>
            </Box>
          </Box>
        </TouchableOpacity>
      );
    },
  ),
);
ProductCard.displayName = "ProductCard";
