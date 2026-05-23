import React from "react";
import { ActivityIndicator, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { router } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";
import { Box } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { AnyError } from "@/types/api";
import { Shimmer } from "@/components/ui/shimmer";
import { DesktopContainer } from "@/components/ui/container";
import { ProductCard } from "@/components/ui/card";

import { useLayout } from "@/hooks/use-layout";
import Await from "@/components/ui/await";

interface FeedResponse {
  next: boolean;
  page: number;
  products: {
    ID: string;
    Title: string;
    Brand: string;
    Currency: string;
    Price: string;
    Category: string;
    Fabric?: string;
    Image?: string;
  }[];
}

export default function Home() {
  const theme = useTheme<Theme>();
  const { cols } = useLayout();
  const isFocused = useIsFocused();

  const query = useInfiniteQuery<FeedResponse, AnyError>({
    queryKey: ["/feed"],
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => (lastPage.next ? allPages.length + 1 : undefined),
  });

  const products = query.data ? query.data.pages.flatMap((page) => page?.products ?? []) : [];

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right"]}
    >
      <DesktopContainer>
        <Await state={query} fallback={<Skeleton />}>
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
                  refreshing={query.isRefetching}
                  onRefresh={query.refetch}
                  tintColor={theme.colors.primary}
                  colors={[theme.colors.primary]}
                />
              }
              ListFooterComponent={() => {
                return query.isFetchingNextPage ? (
                  <Box padding="m" alignItems="center">
                    <ActivityIndicator size="small" />
                  </Box>
                ) : null;
              }}
              onEndReached={() => {
                if (isFocused && query.hasNextPage && !query.isFetchingNextPage) {
                  query.fetchNextPage();
                }
              }}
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
        </Await>
      </DesktopContainer>
    </SafeAreaView>
  );
}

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
        renderItem={() => (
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
        )}
      />
    </Box>
  );
}
