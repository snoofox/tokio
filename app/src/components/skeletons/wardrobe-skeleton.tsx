import React from "react";
import { useWindowDimensions } from "react-native";
import { FlashList } from "@shopify/flash-list";

import { Box } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";

function getCols(w: number): number {
  if (w >= 1024) return 4;
  if (w >= 768) return 3;
  return 2;
}

const SkeletonItem = () => (
  <Box padding="s">
    <Card variant="flat" padding="none" overflow="hidden" backgroundColor="card">
      <Box width="100%" style={{ aspectRatio: 0.75 }} backgroundColor="muted" opacity={0.6} />
      <Box padding="m">
        <Box
          height={16}
          width="70%"
          backgroundColor="muted"
          borderRadius="s"
          opacity={0.6}
          marginBottom="xs"
        />
        <Box height={12} width="50%" backgroundColor="muted" borderRadius="s" opacity={0.4} />
      </Box>
    </Card>
  </Box>
);

export default function WardrobeSkeleton() {
  const { width } = useWindowDimensions();
  const cols = getCols(width);

  const data = Array.from({ length: 8 }, (_, i) => ({ id: i }));

  return (
    <Box flex={1} backgroundColor="background" testID="wardrobe-skeleton">
      <FlashList
        data={data}
        numColumns={cols}
        key={cols}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 8,
          paddingBottom: 100,
        }}
        keyExtractor={(item) => item.id.toString()}
        renderItem={() => <SkeletonItem />}
      />
    </Box>
  );
}
