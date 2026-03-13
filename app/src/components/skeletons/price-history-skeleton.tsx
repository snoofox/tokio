import React from "react";
import { ScrollView, Dimensions } from "react-native";

import { Box } from "@/components/ui/primitives";
import { Shimmer } from "@/components/ui/shimmer";

const { width: w } = Dimensions.get("window");

export default function PriceHistorySkeleton() {
  return (
    <Box flex={1} backgroundColor="background">
      <ScrollView contentContainerStyle={{ padding: 20 }} showsVerticalScrollIndicator={false}>
        {/* Header Skeleton */}
        <Box marginBottom="l">
          <Shimmer height={12} width={80} style={{ marginBottom: 8 }} />
          <Shimmer height={28} width="80%" style={{ marginBottom: 12 }} />
          <Box flexDirection="row" alignItems="center">
            <Shimmer height={24} width={100} />
          </Box>
        </Box>

        {/* Chart Skeleton */}
        <Box marginBottom="l">
          <Shimmer height={220} width="100%" borderRadius={16} />
        </Box>

        {/* Stats Grid Skeleton */}
        <Box flexDirection="row" flexWrap="wrap" gap="m" marginBottom="l">
          {[1, 2, 3, 4].map((i) => (
            <Box
              key={i}
              flex={1}
              minWidth="45%"
              backgroundColor="card"
              p="m"
              borderRadius="m"
              height={70}
              justifyContent="center"
            >
              <Shimmer height={12} width={60} style={{ marginBottom: 8 }} />
              <Shimmer height={18} width={80} />
            </Box>
          ))}
        </Box>

        {/* Insight Card Skeleton */}
        <Box
          backgroundColor="secondary"
          p="l"
          borderRadius="l"
          marginBottom="xl"
          style={{ opacity: 0.5 }}
        >
          <Box flexDirection="row" alignItems="center" marginBottom="s">
            <Shimmer height={20} width={20} borderRadius={10} style={{ marginRight: 8 }} />
            <Shimmer height={18} width={100} />
          </Box>
          <Shimmer height={14} width="100%" style={{ marginBottom: 6 }} />
          <Shimmer height={14} width="90%" />
        </Box>
      </ScrollView>
    </Box>
  );
}
