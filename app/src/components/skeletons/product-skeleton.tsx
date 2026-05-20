import React from "react";
import { ScrollView } from "react-native";
import { useLayout } from "@/hooks/use-layout";

import { Box } from "@/components/ui/primitives";
import { Shimmer } from "@/components/ui/shimmer";

export default function ProductSkeleton() {
  const { isDesktop, width: w } = useLayout();
  const carouselWidth = isDesktop ? 500 : w;
  const carouselHeight = isDesktop ? 650 : w * 1.35;

  return (
    <Box flex={1} backgroundColor="background" testID="product-skeleton">
      <ScrollView showsVerticalScrollIndicator={false}>
        <Box alignItems="center" width="100%">
          {/* Image carousel skeleton */}
          <Box
            height={carouselHeight}
            width={carouselWidth}
            marginTop={isDesktop ? "l" : "none"}
            borderRadius={isDesktop ? "l" : "none"}
            overflow="hidden"
            position="relative"
          >
            <Shimmer width={carouselWidth} height={carouselHeight} />
            {/* Dot indicators skeleton */}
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
              {[0, 1, 2].map((i) => (
                <Box
                  key={i}
                  width={i === 0 ? 12 : 8}
                  height={8}
                  borderRadius="full"
                  backgroundColor="muted"
                  style={{ opacity: i === 0 ? 1 : 0.5 }}
                />
              ))}
            </Box>
          </Box>

          <Box width="100%" style={{ maxWidth: 800 }}>
            {/* Action buttons skeleton */}
            <Box
              flexDirection="row"
              justifyContent="space-between"
              alignItems="center"
              paddingHorizontal="l"
              paddingVertical="l"
            >
              <Box flexDirection="row" gap="m">
                {[1, 2, 3].map((i) => (
                  <Shimmer key={i} width={56} height={56} borderRadius={28} />
                ))}
              </Box>
              <Shimmer width={56} height={56} borderRadius={28} />
            </Box>

            {/* AI Chat button skeleton */}
            <Box paddingHorizontal="l">
              <Shimmer height={64} borderRadius={16} />
            </Box>

            {/* Product info skeleton */}
            <Box paddingHorizontal="l" paddingVertical="l">
              {/* Brand skeleton */}
              <Shimmer height={16} width={80} style={{ marginBottom: 8 }} />

              {/* Title skeleton */}
              <Shimmer height={24} width="90%" style={{ marginBottom: 12 }} />

              {/* Price and category skeleton */}
              <Box flexDirection="row" alignItems="center" marginBottom="l">
                <Shimmer height={28} width={100} style={{ marginRight: 12 }} />
                <Shimmer height={24} width={70} borderRadius={8} />
              </Box>

              {/* Fabric, Fit, Gender, Color cards skeleton */}
              <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
                {[1, 2, 3, 4].map((i) => (
                  <Box key={i} backgroundColor="card" p="m" borderRadius="m" flexBasis="48%">
                    <Shimmer height={12} width={40} style={{ marginBottom: 6 }} />
                    <Shimmer height={16} width={60} />
                  </Box>
                ))}
              </Box>

              {/* Description skeleton */}
              <Box backgroundColor="card" p="m" borderRadius="m" marginBottom="l">
                <Shimmer height={16} width={80} style={{ marginBottom: 8 }} />
                <Shimmer height={14} width="100%" style={{ marginBottom: 4 }} />
                <Shimmer height={14} width="90%" style={{ marginBottom: 4 }} />
                <Shimmer height={14} width="75%" />
              </Box>

              {/* View on Seller's Site button skeleton */}
              <Shimmer height={48} borderRadius={8} />
            </Box>

            {/* Comments header skeleton */}
            <Box paddingHorizontal="l" marginBottom="m">
              <Shimmer height={22} width={100} />
            </Box>

            {/* Comment input skeleton */}
            <Box paddingHorizontal="l" paddingBottom="l">
              <Box flexDirection="row" alignItems="flex-end" gap="s">
                <Shimmer height={48} style={{ flex: 1 }} borderRadius={8} />
                <Shimmer width={48} height={48} borderRadius={8} />
              </Box>
            </Box>

            {/* Comment items skeleton */}
            <Box paddingHorizontal="l" paddingBottom="xl">
              {[1, 2].map((i) => (
                <Box key={i} marginBottom="m">
                  <Box flexDirection="row" alignItems="center" marginBottom="xs">
                    <Shimmer height={32} width={32} borderRadius={16} style={{ marginRight: 8 }} />
                    <Box>
                      <Shimmer height={14} width={80} />
                    </Box>
                  </Box>
                  <Box marginLeft="xl">
                    <Shimmer height={14} width="80%" style={{ marginBottom: 4 }} />
                    <Shimmer height={14} width="60%" />
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        </Box>
      </ScrollView>
    </Box>
  );
}
