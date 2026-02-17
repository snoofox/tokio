import React from "react";
import { useWindowDimensions } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";

import { Box } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Shimmer } from "@/components/ui/shimmer";
import { Theme } from "@/theme";

function getCols(w: number): number {
  if (w >= 1024) return 4;
  if (w >= 768) return 3;
  return 2;
}

const SkeletonItem = () => (
  <Box padding="s">
    <Card variant="flat" padding="none" overflow="hidden" backgroundColor="card">
      <Box width="100%" style={{ aspectRatio: 0.75 }} backgroundColor="muted">
        <Shimmer width="100%" height="100%" borderRadius={0} />
        <Box
          position="absolute"
          top={8}
          right={8}
          width={32}
          height={32}
          borderRadius="s"
          backgroundColor="muted"
        />
      </Box>
      <Box padding="m">
        <Shimmer height={16} width="70%" style={{ marginBottom: 8 }} />
        <Shimmer height={12} width="50%" />
      </Box>
    </Card>
  </Box>
);

export default function WardrobeSkeleton() {
  const theme = useTheme<Theme>();
  const { width } = useWindowDimensions();
  const cols = getCols(width);

  const data = Array.from({ length: 8 }, (_, i) => ({ id: i }));

  return (
    <Box flex={1} backgroundColor="background" testID="wardrobe-skeleton">
      <Box
        flexDirection="row"
        justifyContent="space-between"
        alignItems="center"
        paddingHorizontal="m"
        paddingVertical="m"
        backgroundColor="background"
      >
        <Shimmer height={28} width={120} borderRadius={4} />
        <Shimmer height={40} width={40} borderRadius={20} />
      </Box>
      <FlashList
        data={data}
        numColumns={cols}
        key={cols}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: theme.spacing.s,
          paddingBottom: 100,
        }}
        keyExtractor={(item) => item.id.toString()}
        renderItem={() => <SkeletonItem />}
      />
    </Box>
  );
}
