import React, { useCallback } from "react";
import { useWindowDimensions, ActivityIndicator, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";
import http from "@/utils/http";

import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Theme } from "@/theme";
import { FeedResponse } from "@/types/api";
import HomeSkeleton from "@/components/skeletons/home-skeleton";
import { ErrorHandler, getErrorType } from "@/components/errors";
import { DesktopContainer } from "@/components/desktop-container";
import { ProductCard } from "@/components/product-card";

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
  const isFocused = useIsFocused();

  const {
    data,
    fetchNextPage,
    hasNextPage,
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
    staleTime: 1000 * 60 * 5, // 5 minutes
    refetchOnWindowFocus: false,
  });

  const products = data ? data.pages.flatMap((page) => page?.products ?? []) : [];
  const hasError = !!error;
  const errorType = error ? getErrorType(error) : null;

  const loadMore = useCallback(() => {
    if (isFocused && hasNextPage && !isFetchingNextPage && !hasError) {
      fetchNextPage();
    }
  }, [isFocused, hasNextPage, isFetchingNextPage, hasError, fetchNextPage]);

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
                <ProductCard
                  id={item.ID.toString()}
                  image={item.Image}
                  title={item.Title}
                  price={item.Price}
                  currency={item.Currency}
                  subtitle={[item.Fabric, item.Brand].filter(Boolean).join(" • ")}
                  onPress={() =>
                    router.push({
                      pathname: `/product/[id]`,
                      params: { id: item.ID.toString() },
                    })
                  }
                />
              </Box>
            )}
          />
        </Box>
      </DesktopContainer>
    </SafeAreaView>
  );
}
