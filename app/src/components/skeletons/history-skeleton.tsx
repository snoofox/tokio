import React from "react";
import { ScrollView } from "react-native";
import { useTheme } from "@shopify/restyle";

import { Box } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Shimmer } from "@/components/ui/shimmer";

export default function HistorySkeleton() {
  const theme = useTheme<Theme>();

  return (
    <Box flex={1} backgroundColor="background" testID="history-skeleton">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
      >
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Box
            key={i}
            backgroundColor="card"
            marginHorizontal="m"
            marginVertical="xs"
            padding="m"
            borderRadius="m"
            flexDirection="row"
            alignItems="center"
            borderWidth={0}
            borderColor="transparent"
          >
            <Shimmer width={40} height={40} borderRadius={20} style={{ marginRight: 16 }} />

            <Box flex={1}>
              <Shimmer height={16} width="60%" style={{ marginBottom: 8 }} />
              <Shimmer height={12} width="40%" />
            </Box>

            <Shimmer width={22} height={22} borderRadius={4} />
          </Box>
        ))}
      </ScrollView>
    </Box>
  );
}
