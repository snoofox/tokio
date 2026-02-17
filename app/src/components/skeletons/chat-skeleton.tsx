import React from "react";
import { ScrollView } from "react-native";

import { Box } from "@/components/ui/primitives";
import { Shimmer } from "@/components/ui/shimmer";

export default function ChatSkeleton() {
  return (
    <Box flex={1} backgroundColor="background" testID="chat-skeleton">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 20, paddingTop: 60 }}
      >
        {[1, 2, 3].map((i) => (
          <Box key={i} marginBottom="l" paddingHorizontal="m">
            {/* User message skeleton */}
            <Box alignSelf="flex-end" maxWidth="80%" marginBottom="m">
              <Box
                backgroundColor="primary"
                padding="m"
                borderRadius="l"
                opacity={0.3}
                style={{ borderBottomRightRadius: 4 }}
              >
                <Shimmer height={16} width={120} borderRadius={4} />
              </Box>
            </Box>

            {/* Assistant message skeleton */}
            <Box alignSelf="flex-start" maxWidth="85%">
              <Box
                backgroundColor="card"
                padding="m"
                borderRadius="l"
                borderWidth={0}
                borderColor="transparent"
                style={{ borderBottomLeftRadius: 4 }}
              >
                <Shimmer height={16} width={200} borderRadius={4} style={{ marginBottom: 8 }} />
                <Shimmer height={16} width={150} borderRadius={4} />
              </Box>
            </Box>
          </Box>
        ))}
      </ScrollView>
    </Box>
  );
}
