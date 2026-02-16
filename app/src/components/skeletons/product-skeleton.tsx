import React from "react";
import { ScrollView, Dimensions } from "react-native";

import { Box } from "@/components/ui/primitives";
import { Shimmer } from "@/components/ui/shimmer";

const { width: w } = Dimensions.get("window");

export default function ProductSkeleton() {
  return (
    <Box flex={1} backgroundColor="background" testID="product-skeleton">
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Image skeleton */}
        <Shimmer width={w} style={{ aspectRatio: 0.8 }} />

        {/* Action buttons skeleton */}
        <Box
          flexDirection="row"
          justifyContent="center"
          alignItems="center"
          paddingVertical="l"
          gap="l"
        >
          {[1, 2, 3, 4].map((i) => (
            <Shimmer key={i} width={60} height={60} borderRadius={30} />
          ))}
        </Box>

        {/* Product info skeleton */}
        <Box paddingHorizontal="l" paddingVertical="l">
          <Shimmer height={24} width="90%" style={{ marginBottom: 12 }} />

          <Box flexDirection="row" alignItems="center" marginBottom="m">
            <Shimmer height={28} width={80} style={{ marginRight: 16 }} />
            <Shimmer height={20} width={60} borderRadius={10} />
          </Box>

          <Shimmer height={16} width="50%" style={{ marginBottom: 24 }} />

          {/* Details skeleton */}
          <Box marginTop="m">
            <Shimmer height={18} width={60} style={{ marginBottom: 12 }} />
            {[1, 2, 3].map((i) => (
              <Box key={i} flexDirection="row" marginBottom="xs">
                <Shimmer height={16} width={80} />
                <Shimmer height={16} width={120} style={{ marginLeft: 16 }} />
              </Box>
            ))}
          </Box>
        </Box>

        {/* Divider */}
        <Box height={1} backgroundColor="border" marginHorizontal="l" marginVertical="m" />

        {/* Similar products skeleton */}
        <Box paddingHorizontal="l" paddingBottom="l">
          <Shimmer height={18} width={100} style={{ marginBottom: 16 }} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Box key={i} width={140} marginRight="m">
                <Shimmer borderRadius={12} style={{ aspectRatio: 0.75 }} />
                <Shimmer height={12} width="100%" style={{ marginTop: 8, marginBottom: 4 }} />
                <Shimmer height={12} width={60} />
              </Box>
            ))}
          </ScrollView>
        </Box>

        {/* Divider */}
        <Box height={1} backgroundColor="border" marginHorizontal="l" marginVertical="m" />

        {/* Comments skeleton */}
        <Box paddingHorizontal="l" paddingBottom="xl">
          <Shimmer height={18} width={80} style={{ marginBottom: 16 }} />

          {/* Comment input skeleton */}
          <Box flexDirection="row" alignItems="center" marginBottom="l" gap="s">
            <Shimmer height={40} style={{ flex: 1 }} borderRadius={20} />
            <Shimmer width={40} height={40} borderRadius={20} />
          </Box>

          {/* Comment items skeleton */}
          {[1, 2].map((i) => (
            <Box key={i} marginBottom="m">
              <Box flexDirection="row" alignItems="center" marginBottom="xs">
                <Shimmer height={16} width={60} style={{ marginRight: 8 }} />
                <Shimmer height={12} width={40} />
              </Box>
              <Shimmer height={16} width="80%" />
            </Box>
          ))}
        </Box>
      </ScrollView>
    </Box>
  );
}
