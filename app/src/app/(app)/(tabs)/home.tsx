import React from "react";
import { useWindowDimensions } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";

import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Theme } from "@/theme";

interface Img {
  id: number;
  h: number;
  title: string;
  user: string;
}

const imgs: Img[] = [
  { id: 1, h: 200, title: "Mountain Vista", user: "Alex Chen" },
  { id: 2, h: 280, title: "City Lights", user: "Sarah Kim" },
  { id: 3, h: 320, title: "Ocean Waves", user: "Mike Torres" },
  { id: 4, h: 240, title: "Forest Path", user: "Emma Wilson" },
  { id: 5, h: 360, title: "Desert Sunset", user: "Jake Miller" },
  { id: 6, h: 220, title: "Urban Art", user: "Lily Zhang" },
  { id: 7, h: 300, title: "Coastal View", user: "Tom Brady" },
  { id: 8, h: 260, title: "Night Sky", user: "Maya Patel" },
  { id: 9, h: 340, title: "River Valley", user: "Chris Lee" },
  { id: 10, h: 200, title: "Abstract Forms", user: "Nina Cruz" },
  { id: 11, h: 280, title: "Garden Bloom", user: "Sam Johnson" },
  { id: 12, h: 240, title: "Architecture", user: "Dana White" },
];

function getCols(w: number): number {
  if (w >= 1280) return 4;
  if (w >= 1024) return 3;
  if (w >= 768) return 2;
  return 2;
}

export default function Home() {
  const theme = useTheme<Theme>();
  const { width } = useWindowDimensions();
  const cols = getCols(width);

  return (
    <Box flex={1} backgroundColor="background">
      <FlashList
        data={imgs}
        numColumns={cols}
        key={cols}
        masonry={true}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.s,
          paddingBottom: theme.spacing.xl,
        }}
        ListHeaderComponent={() => (
          <Box
            paddingTop="xl"
            paddingBottom="m"
            marginBottom="s"
            borderBottomWidth={1}
            borderBottomColor="border"
            marginHorizontal="s"
          >
            <Text variant="header">Discover</Text>
            <Text variant="body" color="mutedForeground" marginTop="xs">
              Your style, discovered.
            </Text>
          </Box>
        )}
        renderItem={({ item }) => (
          <Box padding="s">
            <Card variant="flat" padding="none" overflow="hidden">
              {/* Image Placeholder */}
              <Box
                height={item.h}
                backgroundColor="muted"
                width="100%"
                position="relative"
              >
                <Box
                  position="absolute"
                  bottom={0}
                  left={0}
                  right={0}
                  height="20%"
                  opacity={0.1}
                  backgroundColor="foreground"
                />
              </Box>

              {/* Text Content */}
              <Box padding="m">
                <Text variant="body" fontWeight="600" marginBottom="xs">
                  {item.title}
                </Text>
                <Text variant="caption" color="mutedForeground">
                  by {item.user}
                </Text>
              </Box>
            </Card>
          </Box>
        )}
      />
    </Box>
  );
}
