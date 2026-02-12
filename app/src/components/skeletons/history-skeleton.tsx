import React from "react";
import { ScrollView } from "react-native";
import { useTheme } from "@shopify/restyle";

import { Box } from "@/components/ui/primitives";
import { Theme } from "@/theme";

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
            borderWidth={1}
            borderColor="border"
          >
            <Box
              width={40}
              height={40}
              borderRadius="full"
              backgroundColor="muted"
              opacity={0.6}
              marginRight="m"
            />

            <Box flex={1}>
              <Box
                height={16}
                width="60%"
                backgroundColor="muted"
                opacity={0.6}
                borderRadius="s"
                marginBottom="xs"
              />
              <Box height={12} width="40%" backgroundColor="muted" opacity={0.4} borderRadius="s" />
            </Box>

            <Box width={22} height={22} backgroundColor="muted" opacity={0.4} borderRadius="s" />
          </Box>
        ))}
      </ScrollView>
    </Box>
  );
}
