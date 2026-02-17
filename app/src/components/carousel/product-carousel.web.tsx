import React, { useState, memo } from "react";
import { ScrollView } from "react-native";
import { Image } from "expo-image";
import { Box } from "@/components/ui/primitives";
import { IMAGE_CDN } from "@/utils/cfg";

interface ProductCarouselProps {
  images?: string[];
  width: number;
  height: number;
  isDesktop: boolean;
}

export const ProductCarousel = memo(
  ({ images, width, height, isDesktop }: ProductCarouselProps) => {
    const [activeIndex, setActiveIndex] = useState(0);
    if (!images?.length) return null;

    return (
      <Box
        height={height}
        width={width}
        marginTop={isDesktop ? "l" : "none"}
        borderRadius={isDesktop ? "l" : "none"}
        overflow="hidden"
        position="relative"
      >
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={(e) => {
            const offset = e.nativeEvent.contentOffset.x;
            setActiveIndex(Math.round(offset / width));
          }}
          scrollEventThrottle={16}
        >
          {images.map((img, i) => (
            <Box key={i} width={width} height="100%" backgroundColor="card">
              <Image
                source={`${IMAGE_CDN}${img}`}
                style={{ width: "100%", height: "100%" }}
                contentFit="contain"
                transition={200}
              />
            </Box>
          ))}
        </ScrollView>

        {/* Dot Indicator */}
        {images.length > 1 && (
          <Box
            position="absolute"
            bottom={16}
            left={0}
            right={0}
            flexDirection="row"
            justifyContent="center"
            alignItems="center"
            gap="s"
          >
            {images.map((_, i) => (
              <Box
                key={i}
                width={i === activeIndex ? 12 : 8}
                height={8}
                borderRadius="full"
                backgroundColor={i === activeIndex ? "secondary" : "white"}
                style={{
                  opacity: i === activeIndex ? 1 : 0.5,
                  borderWidth: 1,
                  borderColor: "rgba(0,0,0,0.1)",
                }}
              />
            ))}
          </Box>
        )}
      </Box>
    );
  },
);

ProductCarousel.displayName = "ProductCarousel";
