import React from "react";
import { useWindowDimensions } from "react-native";
import { FlashList } from "@shopify/flash-list";

import { Box } from "@/components/ui/primitives";

function getCols(w: number): number {
  if (w >= 1024) return 4;
  if (w >= 768) return 3;
  return 2;
}

const SkeletonItem = () => (
  <Box flex={1} margin="xs" marginBottom="l">
    <Box
      width="100%"
      style={{ aspectRatio: 0.75 }}
      backgroundColor="muted"
      borderRadius="m"
      opacity={0.6}
      marginBottom="s"
    />
    <Box paddingHorizontal="xs">
      <Box
        height={14}
        width="60%"
        backgroundColor="muted"
        borderRadius="s"
        opacity={0.6}
        marginBottom="xs"
      />
      <Box height={12} width="80%" backgroundColor="muted" borderRadius="s" opacity={0.4} />
    </Box>
  </Box>
);

export default function SearchSkeleton() {
  const { width } = useWindowDimensions();
  const cols = getCols(width);

  const data = Array.from({ length: 12 }, (_, i) => ({ id: i }));

  return (
    <Box flex={1} backgroundColor="background" testID="search-skeleton">
      <FlashList
        data={data}
        numColumns={cols}
        key={cols}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 8,
          paddingTop: 16,
          paddingBottom: 100,
        }}
        keyExtractor={(item) => item.id.toString()}
        renderItem={() => <SkeletonItem />}
      />
    </Box>
  );
}
