import React from "react";
import { useWindowDimensions } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";

import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Theme } from "@/theme";

function getCols(w: number): number {
    if (w >= 1600) return 6;
    if (w >= 1280) return 5;
    if (w >= 1024) return 4;
    if (w >= 768) return 3;
    return 2;
}

const SkeletonItem = () => (
    <Box padding="s">
        <Card variant="flat" padding="none" overflow="hidden" borderWidth={0} backgroundColor="card">
            <Box
                width="100%"
                backgroundColor="muted"
                style={{ aspectRatio: 0.75 }}
                opacity={0.6}
            />
            <Box padding="m">
                <Box
                    height={16}
                    backgroundColor="muted"
                    borderRadius="s"
                    marginBottom="xs"
                    opacity={0.6}
                />
                <Box
                    height={12}
                    backgroundColor="muted"
                    borderRadius="s"
                    width="70%"
                    opacity={0.4}
                />
            </Box>
        </Card>
    </Box>
);

export default function HomeSkeleton() {
    const theme = useTheme<Theme>();
    const { width } = useWindowDimensions();
    const cols = getCols(width);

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
                ListHeaderComponent={() => (
                    <Box
                        paddingTop="xl"
                        paddingBottom="m"
                        marginBottom="s"
                        marginHorizontal="s"
                    >
                        <Text variant="header" letterSpacing={-1}>Discover</Text>
                        <Box
                            width={60}
                            height={4}
                            backgroundColor="primary"
                            marginTop="s"
                            borderRadius="full"
                        />
                    </Box>
                )}
                renderItem={() => <SkeletonItem />}
            />
        </Box>
    );
}
