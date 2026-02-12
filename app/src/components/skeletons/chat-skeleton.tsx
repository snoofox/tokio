import React from "react";
import { ScrollView } from "react-native";

import { Box } from "@/components/ui/primitives";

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
                <Box
                  height={16}
                  width={120}
                  backgroundColor="white"
                  opacity={0.6}
                  borderRadius="s"
                />
              </Box>
            </Box>

            {/* Assistant message skeleton */}
            <Box alignSelf="flex-start" maxWidth="85%">
              <Box
                backgroundColor="card"
                padding="m"
                borderRadius="l"
                borderWidth={1}
                borderColor="border"
                style={{ borderBottomLeftRadius: 4 }}
              >
                <Box
                  height={16}
                  width={200}
                  backgroundColor="muted"
                  opacity={0.6}
                  borderRadius="s"
                  marginBottom="s"
                />
                <Box
                  height={16}
                  width={150}
                  backgroundColor="muted"
                  opacity={0.4}
                  borderRadius="s"
                />
              </Box>
            </Box>
          </Box>
        ))}
      </ScrollView>
    </Box>
  );
}
