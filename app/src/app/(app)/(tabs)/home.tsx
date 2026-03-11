import React, { useCallback } from "react";
import {
  useWindowDimensions,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import http from "@/utils/http";

import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Theme } from "@/theme";
import { IMAGE_CDN } from "@/utils/cfg";
import { FeedResponse } from "@/types/api";
import HomeSkeleton from "@/components/skeletons/home-skeleton";
import { ErrorHandler, getErrorType } from "@/components/errors";
import { DesktopContainer } from "@/components/desktop-container";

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
  const isDesktop = width >= 768;

  const getCurrencySymbol = (currency: string) => {
    switch (currency) {
      case "INR":
        return "₹";
      case "USD":
        return "$";
      case "EUR":
        return "€";
      default:
        return "";
    }
  };

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isRefetching,
    error,
    refetch,
    isLoading,
  } = useInfiniteQuery<FeedResponse>({
    queryKey: ["/feed"],
    queryFn: async ({ pageParam = 1 }) => {
      const res = await http.get(`/feed?page=${pageParam}`);
      return res.data;
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.next ? allPages.length + 1 : undefined;
    },
  });

  const products = data ? data.pages.flatMap((page) => page?.products ?? []) : [];
  const isEmpty = data?.pages?.[0]?.products?.length === 0;
  const isEndReached = !hasNextPage;
  const hasError = !!error;
  const errorType = error ? getErrorType(error) : null;

  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage && !hasError) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, hasError, fetchNextPage]);

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  if (isLoading && !data) {
    return <HomeSkeleton />;
  }

  if (error && !data) {
    return <ErrorHandler error={error} onRetry={() => refetch()} />;
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right", "bottom"]}
    >
      <DesktopContainer>
        <Box flex={1} backgroundColor="background">
          <FlashList
            data={products}
            numColumns={cols}
            key={cols}
            masonry={true}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode="on-drag"
            overScrollMode="never"
            contentContainerStyle={{
              paddingHorizontal: theme.spacing.s,
              paddingBottom: theme.spacing.xl,
            }}
            keyExtractor={(item) => item.ID.toString()}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={onRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
            ListFooterComponent={() => {
              if (hasError && products.length > 0) {
                return (
                  <Box padding="xl" alignItems="center">
                    <Text
                      variant="body"
                      color="mutedForeground"
                      marginBottom="m"
                      textAlign="center"
                    >
                      {errorType === "rate_limit"
                        ? "Slow down! Wait a moment before loading more."
                        : "Couldn't load more items"}
                    </Text>
                    <Button onPress={() => refetch()} label="Retry" variant="outline" block />
                  </Box>
                );
              }
              return isFetchingNextPage ? (
                <Box padding="m" alignItems="center">
                  <ActivityIndicator size="small" />
                </Box>
              ) : null;
            }}
            onEndReached={loadMore}
            onEndReachedThreshold={0.5}
            renderItem={({ item }) => (
              <Box padding="s">
                <TouchableOpacity
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    router.push({
                      pathname: `/product/[id]`,
                      params: {
                        id: item.ID.toString(),
                      },
                    });
                  }}
                  activeOpacity={0.8}
                >
                  <Card variant="flat" padding="none" overflow="hidden" backgroundColor="card">
                    <Box
                      width="100%"
                      backgroundColor="muted"
                      position="relative"
                      style={{ aspectRatio: 0.75 }}
                    >
                      {item.Image && (
                        <Image
                          source={`${IMAGE_CDN}${item.Image}`}
                          style={{ width: "100%", height: "100%" }}
                          contentFit="cover"
                          transition={200}
                          recyclingKey={item.ID.toString()}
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
                      >
                        <Text variant="caption" fontWeight="800">
                          {getCurrencySymbol(item.Currency)} {item.Price}
                        </Text>
                      </Box>
                    </Box>

                    <Box padding="m">
                      <Text variant="body" fontWeight="700" marginBottom="xs" numberOfLines={2}>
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
                </TouchableOpacity>
              </Box>
            )}
          />
        </Box>
      </DesktopContainer>
    </SafeAreaView>
  );
}
