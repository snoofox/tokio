import React from "react";
import { useLayout } from "@/hooks/use-layout";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";

import { Box } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Shimmer } from "@/components/ui/shimmer";

const SkeletonItem = () => (
  <Box padding="s">
    <Box borderRadius="m" padding="none" overflow="hidden" backgroundColor="card">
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
    </Box>
  </Box>
);

export default function HomeSkeleton() {
  const theme = useTheme<Theme>();
  const { cols } = useLayout();

  const data = Array.from({ length: 12 }, (_, i) => ({ id: i }));

  return (
    <Box flex={1} backgroundColor="background" testID="home-skeleton">
      <FlashList
        data={data}
        numColumns={cols}
        key={cols}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.s,
          paddingBottom: theme.spacing.xl,
        }}
        keyExtractor={(item) => item.id.toString()}
        renderItem={() => <SkeletonItem />}
      />
    </Box>
  );
}
