import React, { useCallback } from "react";
import { useWindowDimensions, Image, ActivityIndicator, TouchableOpacity } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";
import useSWRInfinite from "swr/infinite";

import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Theme } from "@/theme";
import { IMAGE_CDN } from "@/utils/cfg";
import { FeedResponse } from "@/types/api";
import HomeSkeleton from "@/components/skeletons/home_skeleton";

function getCols(w: number): number {
  if (w >= 1600) return 6;
  if (w >= 1280) return 5;
  if (w >= 1024) return 4;
  if (w >= 768) return 3;
  return 2;
}

export default function Home() {
  const theme = useTheme<Theme>();
  const { width } = useWindowDimensions();
  const cols = getCols(width);

  const getKey = (pageIndex: number, previousPageData: FeedResponse | null) => {
    if (previousPageData && !previousPageData.next) return null;
    return `/feed?page=${pageIndex + 1}`;
  };

  const { data, size, setSize, isLoading, isValidating } = useSWRInfinite<FeedResponse>(
    getKey,
    {
      revalidateFirstPage: false,
      revalidateAll: false,
      persistSize: true,
      parallel: false,
    }
  );

  const products = data ? data.flatMap((page) => page?.products ?? []) : [];
  const isEmpty = data?.[0]?.products?.length === 0;
  const isEndReached = data && data[data.length - 1]?.next === false;

  const loadMore = useCallback(() => {
    if (!isLoading && !isValidating && !isEndReached) {
      setSize(size + 1);
    }
  }, [isLoading, isValidating, isEndReached, size, setSize]);

  if (isLoading && !data) {
    return <HomeSkeleton />;
  }

  return (
    <Box flex={1} backgroundColor="background">
      <FlashList
        data={products}
        numColumns={cols}
        key={cols}
        masonry={true}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.s,
          paddingBottom: theme.spacing.xl,
        }}
        keyExtractor={(item) => item.ID.toString()}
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
        ListFooterComponent={() =>
          isValidating && !isEmpty ? (
            <Box padding="m" alignItems="center">
              <ActivityIndicator size="small" />
            </Box>
          ) : null
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        renderItem={({ item }) => (
          <Box padding="s">
            <TouchableOpacity
              onPress={() => router.push({
                pathname: `/product/[id]`,
                params: {
                  id: item.ID.toString()
                }
              })}
              activeOpacity={0.8}
            >
              <Box
                style={{
                  shadowColor: "#000",
                  shadowOffset: { width: 2, height: 2 },
                  shadowOpacity: 0.2,
                  shadowRadius: 0,
                  elevation: 2,
                }}
              >
                <Card
                  variant="flat"
                  padding="none"
                  overflow="hidden"
                  borderWidth={0}
                  backgroundColor="card"
                >
                  <Box
                    width="100%"
                    backgroundColor="muted"
                    position="relative"
                    style={{ aspectRatio: 0.75 }}
                  >
                    {item.Image && (
                      <Image
                        source={{
                          uri: `${IMAGE_CDN}${item.Image}`,
                        }}
                        style={{ width: "100%", height: "100%" }}
                        resizeMode="cover"
                      />
                    )}

                    <Box
                      position="absolute"
                      bottom={8}
                      right={8}
                      backgroundColor="background"
                      paddingHorizontal="s"
                      paddingVertical="xs"
                      borderRadius="s"
                      borderWidth={2}
                      borderColor="border"
                    >
                      <Text variant="caption" fontWeight="800">
                        {item.Price}
                      </Text>
                    </Box>
                  </Box>

                  <Box padding="m">
                    <Text
                      variant="body"
                      fontWeight="700"
                      marginBottom="xs"
                      numberOfLines={2}
                    >
                      {item.Title}
                    </Text>

                    <Text
                      variant="caption"
                      color="mutedForeground"
                      textTransform="capitalize"
                      fontWeight="600"
                    >
                      {item.Category} {item.Fabric ? `• ${item.Fabric}` : ""}
                    </Text>
                  </Box>
                </Card>
              </Box>
            </TouchableOpacity>
          </Box>
        )}
      />
    </Box>
  );
}
