import React from "react";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Box } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";

export default function ProfileSkeleton() {
  return (
    <Box flex={1} backgroundColor="background" testID="profile-skeleton">
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Header Skeleton */}
          <Box alignItems="center" paddingTop="xl" paddingBottom="l" paddingHorizontal="m">
            <Box
              width={100}
              height={100}
              borderRadius="l"
              backgroundColor="muted"
              opacity={0.6}
              marginBottom="m"
            />

            <Box height={28} width={180} backgroundColor="muted" opacity={0.6} borderRadius="s" />
            <Box
              height={16}
              width={140}
              backgroundColor="muted"
              opacity={0.4}
              borderRadius="s"
              marginTop="s"
              marginBottom="l"
            />

            <Box flexDirection="row" alignItems="center">
              <Box height={42} width={120} backgroundColor="muted" opacity={0.6} borderRadius="s" />
              <Box width={16} />
              <Box height={42} width={42} backgroundColor="muted" opacity={0.6} borderRadius="s" />
            </Box>
          </Box>

          {/* Stats Skeleton */}
          <Box paddingHorizontal="m" marginBottom="l">
            <Card variant="flat" padding="m" backgroundColor="card">
              <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                {[1, 2, 3].map((i) => (
                  <Box key={i} alignItems="center" flex={1}>
                    <Box
                      height={24}
                      width={40}
                      backgroundColor="muted"
                      opacity={0.6}
                      borderRadius="s"
                    />
                    <Box
                      height={12}
                      width={50}
                      backgroundColor="muted"
                      opacity={0.4}
                      borderRadius="s"
                      marginTop="xs"
                    />
                  </Box>
                ))}
              </Box>
            </Card>
          </Box>

          {/* Menu Sections Skeleton */}
          {[1, 2].map((section) => (
            <Box key={section} paddingHorizontal="m" marginBottom="l">
              <Box
                height={18}
                width={100}
                backgroundColor="muted"
                opacity={0.6}
                borderRadius="s"
                marginBottom="s"
              />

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
                      <Box
                        height={32}
                        width={32}
                        backgroundColor="muted"
                        opacity={0.6}
                        borderRadius="s"
                        marginRight="m"
                      />
                      <Box
                        height={16}
                        width={120}
                        backgroundColor="muted"
                        opacity={0.4}
                        borderRadius="s"
                      />
                    </Box>
                    <Box
                      height={24}
                      width={24}
                      backgroundColor="muted"
                      opacity={0.4}
                      borderRadius="full"
                    />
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
