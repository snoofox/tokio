import React, { useCallback } from "react";
import { ActivityIndicator, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";

import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Theme } from "@/theme";
import { FeedResponse } from "@/types/api";
import { Shimmer } from "@/components/ui/shimmer";
import axios from "axios";
import { ErrorHandler } from "@/components/errors";
import { DesktopContainer } from "@/components/ui/container";
import { ProductCard } from "@/components/ui/card";
import http from "@/libs/http";

import { useLayout } from "@/hooks/use-layout";

export default function Home() {
  const theme = useTheme<Theme>();
  const { cols } = useLayout();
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
  const isRateLimited = axios.isAxiosError(error) && error.response?.status === 429;

  const loadMore = useCallback(() => {
    if (isFocused && hasNextPage && !isFetchingNextPage && !hasError) {
      fetchNextPage();
    }
  }, [isFocused, hasNextPage, isFetchingNextPage, hasError, fetchNextPage]);

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  if (isLoading && !data) {
    return <Skeleton />;
  }

  if (error && !data) {
    return <ErrorHandler error={error} onRetry={() => refetch()} />;
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right"]}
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
                      {isRateLimited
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

const SkeletonItem = () => (
  <Box padding="s">
    <Box borderRadius="m" padding="none" overflow="hidden" backgroundColor="card">
      <Box width="100%" style={{ aspectRatio: 0.75 }} backgroundColor="muted">
        <Shimmer width="100%" height="100%" borderRadius={0} />
        <Box position="absolute" bottom={8} right={8}>
          <Shimmer width={50} height={20} borderRadius={4} />
        </Box>
      </Box>
      <Box padding="m">
        <Shimmer height={14} width="90%" style={{ marginBottom: 6 }} />
        <Shimmer height={14} width="70%" style={{ marginBottom: 6 }} />
        <Shimmer height={14} width="50%" />
      </Box>
    </Box>
  </Box>
);

function Skeleton() {
  const theme = useTheme<Theme>();
  const { cols } = useLayout();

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
        renderItem={() => <SkeletonItem />}
      />
    </Box>
  );
}
