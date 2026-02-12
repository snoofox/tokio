import React from "react";
import { ScrollView } from "react-native";
import { useTheme } from "@shopify/restyle";

import { Box } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Theme } from "@/theme";

export default function PersonalInfoSkeleton() {
  const theme = useTheme<Theme>();

  return (
    <Box flex={1} backgroundColor="background" testID="personal-info-skeleton">
      <ScrollView contentContainerStyle={{ padding: theme.spacing.m }}>
        <Box alignItems="center" marginBottom="l">
          <Box width={100} height={100} borderRadius="full" backgroundColor="muted" opacity={0.6} />
          <Box
            height={24}
            width={120}
            backgroundColor="muted"
            opacity={0.6}
            borderRadius="s"
            marginTop="m"
          />
          <Box
            height={16}
            width={160}
            backgroundColor="muted"
            opacity={0.4}
            borderRadius="s"
            marginTop="xs"
          />
        </Box>

        <Card padding="l" variant="flat" backgroundColor="card">
          <Box
            height={20}
            width={150}
            backgroundColor="muted"
            opacity={0.6}
            borderRadius="s"
            marginBottom="m"
          />

          {[1, 2, 3].map((i) => (
            <Box key={i} marginBottom="m">
              <Box
                height={16}
                width={80}
                backgroundColor="muted"
                opacity={0.4}
                borderRadius="s"
                marginBottom="s"
              />
              <Box
                height={52}
                width="100%"
                backgroundColor="muted"
                opacity={0.2}
                borderRadius="s"
              />
            </Box>
          ))}

          <Box
            height={16}
            width={60}
            backgroundColor="muted"
            opacity={0.4}
            borderRadius="s"
            marginBottom="s"
          />
          <Box flexDirection="row" gap="s" marginBottom="m">
            {[1, 2, 3].map((i) => (
              <Box
                key={i}
                flex={1}
                height={52}
                backgroundColor="muted"
                opacity={0.2}
                borderRadius="s"
              />
            ))}
          </Box>

          <Box
            height={16}
            width={70}
            backgroundColor="muted"
            opacity={0.4}
            borderRadius="s"
            marginBottom="s"
          />
          <Box
            height={52}
            width="100%"
            backgroundColor="muted"
            opacity={0.2}
            borderRadius="s"
            marginBottom="l"
          />

          <Box height={48} width="100%" backgroundColor="muted" opacity={0.6} borderRadius="s" />
        </Card>
      </ScrollView>
    </Box>
  );
}
