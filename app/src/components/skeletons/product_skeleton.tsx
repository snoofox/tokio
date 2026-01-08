import React from "react";
import { ScrollView, Dimensions } from "react-native";
import { useTheme } from "@shopify/restyle";

import { Box } from "@/components/ui/primitives";
import { Theme } from "@/theme";

const { width: w } = Dimensions.get("window");

export default function ProductSkeleton() {
    const theme = useTheme<Theme>();

    return (
        <Box flex={1} backgroundColor="background" testID="product-skeleton">
            <ScrollView showsVerticalScrollIndicator={false}>
                {/* Image skeleton */}
                <Box width={w} style={{ aspectRatio: 0.8 }} backgroundColor="muted" opacity={0.6} />

                {/* Action buttons skeleton */}
                <Box
                    flexDirection="row"
                    justifyContent="center"
                    alignItems="center"
                    paddingVertical="l"
                    gap="l"
                >
                    {[1, 2, 3, 4].map((i) => (
                        <Box
                            key={i}
                            width={60}
                            height={60}
                            borderRadius="full"
                            backgroundColor="muted"
                            opacity={0.6}
                        />
                    ))}
                </Box>

                {/* Product info skeleton */}
                <Box paddingHorizontal="l" paddingVertical="l">
                    <Box
                        height={24}
                        backgroundColor="muted"
                        borderRadius="s"
                        marginBottom="s"
                        opacity={0.6}
                    />

                    <Box flexDirection="row" alignItems="center" marginBottom="m">
                        <Box
                            height={28}
                            width={80}
                            backgroundColor="muted"
                            borderRadius="s"
                            marginRight="m"
                            opacity={0.6}
                        />
                        <Box
                            height={20}
                            width={60}
                            backgroundColor="muted"
                            borderRadius="m"
                            opacity={0.4}
                        />
                    </Box>

                    <Box
                        height={16}
                        width="50%"
                        backgroundColor="muted"
                        borderRadius="s"
                        marginBottom="m"
                        opacity={0.4}
                    />

                    {/* Details skeleton */}
                    <Box marginTop="m">
                        <Box
                            height={18}
                            width={60}
                            backgroundColor="muted"
                            borderRadius="s"
                            marginBottom="s"
                            opacity={0.6}
                        />
                        {[1, 2, 3].map((i) => (
                            <Box key={i} flexDirection="row" marginBottom="xs">
                                <Box
                                    height={16}
                                    width={80}
                                    backgroundColor="muted"
                                    borderRadius="s"
                                    opacity={0.4}
                                />
                                <Box
                                    height={16}
                                    width={120}
                                    backgroundColor="muted"
                                    borderRadius="s"
                                    marginLeft="m"
                                    opacity={0.4}
                                />
                            </Box>
                        ))}
                    </Box>
                </Box>

                {/* Divider */}
                <Box height={1} backgroundColor="border" marginHorizontal="l" marginVertical="m" />

                {/* Similar products skeleton */}
                <Box paddingHorizontal="l" paddingBottom="l">
                    <Box
                        height={18}
                        width={100}
                        backgroundColor="muted"
                        borderRadius="s"
                        marginBottom="m"
                        opacity={0.6}
                    />
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {[1, 2, 3, 4, 5].map((i) => (
                            <Box key={i} width={140} marginRight="m">
                                <Box
                                    backgroundColor="muted"
                                    borderRadius="m"
                                    style={{ aspectRatio: 0.75 }}
                                    marginBottom="s"
                                    opacity={0.6}
                                />
                                <Box
                                    height={12}
                                    backgroundColor="muted"
                                    borderRadius="s"
                                    marginBottom="xs"
                                    opacity={0.4}
                                />
                                <Box
                                    height={12}
                                    width={60}
                                    backgroundColor="muted"
                                    borderRadius="s"
                                    opacity={0.4}
                                />
                            </Box>
                        ))}
                    </ScrollView>
                </Box>

                {/* Divider */}
                <Box height={1} backgroundColor="border" marginHorizontal="l" marginVertical="m" />

                {/* Comments skeleton */}
                <Box paddingHorizontal="l" paddingBottom="xl">
                    <Box
                        height={18}
                        width={80}
                        backgroundColor="muted"
                        borderRadius="s"
                        marginBottom="m"
                        opacity={0.6}
                    />

                    {/* Comment input skeleton */}
                    <Box
                        flexDirection="row"
                        alignItems="center"
                        marginBottom="l"
                        gap="s"
                    >
                        <Box
                            flex={1}
                            height={40}
                            backgroundColor="muted"
                            borderRadius="m"
                            opacity={0.4}
                        />
                        <Box
                            width={40}
                            height={40}
                            borderRadius="full"
                            backgroundColor="muted"
                            opacity={0.6}
                        />
                    </Box>

                    {/* Comment items skeleton */}
                    {[1, 2].map((i) => (
                        <Box key={i} marginBottom="m">
                            <Box flexDirection="row" alignItems="center" marginBottom="xs">
                                <Box
                                    height={16}
                                    width={60}
                                    backgroundColor="muted"
                                    borderRadius="s"
                                    marginRight="s"
                                    opacity={0.6}
                                />
                                <Box
                                    height={12}
                                    width={40}
                                    backgroundColor="muted"
                                    borderRadius="s"
                                    opacity={0.4}
                                />
                            </Box>
                            <Box
                                height={16}
                                width="80%"
                                backgroundColor="muted"
                                borderRadius="s"
                                opacity={0.4}
                            />
                        </Box>
                    ))}
                </Box>
            </ScrollView>
        </Box>
    );
}
