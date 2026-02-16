import React from "react";
import { ScrollView } from "react-native";
import { useTheme } from "@shopify/restyle";

import { Box } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Theme } from "@/theme";
import { Shimmer } from "@/components/ui/shimmer";

export default function PersonalInfoSkeleton() {
  const theme = useTheme<Theme>();

  return (
    <Box flex={1} backgroundColor="background" testID="personal-info-skeleton">
      <ScrollView contentContainerStyle={{ padding: theme.spacing.m }}>
        <Box alignItems="center" marginBottom="l">
          <Shimmer width={100} height={100} borderRadius={50} />
          <Shimmer height={24} width={120} style={{ marginTop: 16 }} />
          <Shimmer height={16} width={160} style={{ marginTop: 8 }} />
        </Box>

        <Card padding="l" variant="flat" backgroundColor="card">
          <Shimmer height={20} width={150} style={{ marginBottom: 24 }} />

          {[1, 2, 3].map((i) => (
            <Box key={i} marginBottom="m">
              <Shimmer height={16} width={80} style={{ marginBottom: 8 }} />
              <Shimmer height={52} width="100%" />
            </Box>
          ))}

          <Shimmer height={16} width={60} style={{ marginBottom: 8 }} />
          <Box flexDirection="row" gap="s" marginBottom="m">
            {[1, 2, 3].map((i) => (
              <Shimmer key={i} style={{ flex: 1 }} height={52} />
            ))}
          </Box>

          <Shimmer height={16} width={70} style={{ marginBottom: 8 }} />
          <Shimmer height={52} width="100%" style={{ marginBottom: 24 }} />

          <Shimmer height={48} width="100%" />
        </Card>
      </ScrollView>
    </Box>
  );
}
