import React from "react";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@shopify/restyle";

import { Box } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Shimmer } from "@/components/ui/shimmer";
import { Theme } from "@/theme";

export default function ProfileSkeleton() {
  const theme = useTheme<Theme>();

  return (
    <Box flex={1} backgroundColor="background" testID="profile-skeleton">
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Header Skeleton */}
          <Box alignItems="center" paddingTop="xl" paddingBottom="l" paddingHorizontal="m">
            <Shimmer width={100} height={100} borderRadius={12} style={{ marginBottom: 16 }} />

            <Shimmer height={28} width={180} />
            <Shimmer height={16} width={140} style={{ marginTop: 8, marginBottom: 24 }} />

            <Box flexDirection="row" alignItems="center">
              <Shimmer height={42} width={120} />
              <Box width={16} />
              <Shimmer height={42} width={42} />
            </Box>
          </Box>

          {/* Stats Skeleton */}
          <Box paddingHorizontal="m" marginBottom="l">
            <Card variant="flat" padding="m" backgroundColor="card">
              <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                {[1, 2, 3].map((i) => (
                  <Box key={i} alignItems="center" flex={1}>
                    <Shimmer height={24} width={40} style={{ marginBottom: 4 }} />
                    <Shimmer height={12} width={50} />
                  </Box>
                ))}
              </Box>
            </Card>
          </Box>

          {/* Menu Sections Skeleton */}
          {[1, 2].map((section) => (
            <Box key={section} paddingHorizontal="m" marginBottom="l">
              <Shimmer height={18} width={100} style={{ marginBottom: 12 }} />

              <Card
                paddingHorizontal="m"
                paddingVertical="xs"
                backgroundColor="card"
                variant="flat"
              >
                {[1, 2, 3].map((item, idx) => (
                  <Box
                    key={idx}
                    paddingVertical="m"
                    flexDirection="row"
                    alignItems="center"
                    justifyContent="space-between"
                  >
                    <Box flexDirection="row" alignItems="center">
                      <Shimmer height={32} width={32} style={{ marginRight: 16 }} />
                      <Shimmer height={16} width={120} />
                    </Box>
                    <Shimmer height={24} width={24} borderRadius={12} />
                  </Box>
                ))}
              </Card>
            </Box>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Box>
  );
}
