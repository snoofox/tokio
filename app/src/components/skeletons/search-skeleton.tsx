import React from "react";
import { useWindowDimensions } from "react-native";
import { FlashList } from "@shopify/flash-list";

import { Box } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Shimmer } from "@/components/ui/shimmer";

function getCols(w: number): number {
  if (w >= 1024) return 4;
  if (w >= 768) return 3;
  return 2;
}

const SkeletonItem = () => (
  <Box flex={1} padding="s">
    <Card variant="flat" padding="none" overflow="hidden" backgroundColor="card">
      <Box width="100%" style={{ aspectRatio: 0.75 }} backgroundColor="muted">
        <Shimmer width="100%" height="100%" borderRadius={0} />
        <Box position="absolute" bottom={8} right={8}>
          <Shimmer width={50} height={20} borderRadius={4} />
        </Box>
      </Box>
      <Box padding="m">
        <Shimmer height={14} width="90%" style={{ marginBottom: 6 }} />
        <Shimmer height={14} width="70%" style={{ marginBottom: 6 }} />
        <Shimmer height={14} width="50%" />
      </Box>
    </Card>
  </Box>
);

export default function SearchSkeleton() {
  const { width } = useWindowDimensions();
  const cols = getCols(width);

  const data = Array.from({ length: 8 }, (_, i) => ({ id: i }));

  return (
    <Box flex={1} backgroundColor="background" testID="search-skeleton">
      <FlashList
        data={data}
        numColumns={cols}
        key={cols}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 8,
          paddingTop: 8,
          paddingBottom: 100,
        }}
        keyExtractor={(item) => item.id.toString()}
        renderItem={() => <SkeletonItem />}
      />
    </Box>
  );
}
