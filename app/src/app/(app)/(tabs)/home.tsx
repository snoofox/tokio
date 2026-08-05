import React from "react";
import { RefreshControl, TouchableOpacity, Pressable, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { router, useLocalSearchParams, Link } from "expo-router";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import http from "@/libs/http";
import { toast } from "@/libs/toast";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { AnyError } from "@/types/api";
import { Shimmer } from "@/components/ui/shimmer";
import { DesktopContainer } from "@/components/ui/container";
import { ProductCard } from "@/components/ui/card";
import { useAuth } from "@/ctx/auth";

import { useLayout } from "@/hooks/use-layout";
import Await from "@/components/ui/await";

import VoidSvg from "@/assets/svg/undraw_void_wez2.svg";

interface FeedResponse {
  next: boolean;
  page: number;
  products: {
    ID: string;
    Title: string;
    Brand: string;
    StoreName?: string;
    StoreDomain?: string;
    Currency: string;
    Price: number;
    Category: string;
    Fabric?: string;
    Image?: string;
  }[];
}

export default function Home() {
  const theme = useTheme<Theme>();
  const { cols, isDesktop } = useLayout();
  const isFocused = useIsFocused();
  const { user } = useAuth();
  const qc = useQueryClient();

  const { mutate: likeProduct } = useMutation({
    mutationFn: (productId: string) =>
      http.post("/event", { product_id: productId, action: "like" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/likes"] });
    },
    onError: () => toast.error("Couldn't like this. Try again."),
  });

  const params = useLocalSearchParams();
  const userGender = user?.Gender || "All";
  const selectedGender = (params.gender as string) || userGender;
  const selectedCategory = (params.category as string) || "All";
  const isSale = params.sale === "true";

  const oppositeGenderLabel = userGender === "male" ? "Women" : "Men";
  const oppositeGenderValue = userGender === "male" ? "female" : "male";

  const FEED_TABS = [
    { label: "For You", category: "All", gender: userGender, sale: false },
    { label: "Sale", category: "All", gender: userGender, sale: true },
    { label: oppositeGenderLabel, category: "All", gender: oppositeGenderValue, sale: false },
    { label: "Tops", category: "Tops", gender: userGender, sale: false },
    { label: "Footwear", category: "Footwear", gender: userGender, sale: false },
    { label: "Activewear", category: "Activewear", gender: userGender, sale: false },
  ];

  const activeTabLabel =
    FEED_TABS.find(
      (t) => t.category === selectedCategory && t.gender === selectedGender && t.sale === isSale,
    )?.label || "For You";

  const queryParts = [];
  if (selectedGender && selectedGender !== "All")
    queryParts.push(`gender=${encodeURIComponent(selectedGender)}`);
  if (selectedCategory && selectedCategory !== "All")
    queryParts.push(`category=${encodeURIComponent(selectedCategory)}`);
  if (isSale) queryParts.push(`sale=true`);
  const qs = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";

  const query = useInfiniteQuery<FeedResponse, AnyError>({
    queryKey: [`/feed${qs}`],
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => (lastPage.next ? allPages.length + 1 : undefined),
    enabled: isFocused,
  });

  const products = query.data ? query.data.pages.flatMap((page) => page?.products ?? []) : [];

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right"]}
    >
      <DesktopContainer>
        {!isDesktop && (
          <Box
            flexDirection="row"
            alignItems="center"
            paddingHorizontal="m"
            paddingTop="m"
            paddingBottom="l"
            backgroundColor="background"
          >
            <Text
              variant="header"
              color="foreground"
              style={{
                fontSize: 32,
                lineHeight: 36,
                textTransform: "lowercase",
                letterSpacing: -1.5,
              }}
            >
              {"tokio"}
              <Text color="primary" style={{ fontSize: 36, lineHeight: 36 }}>
                {"."}
              </Text>
            </Text>
          </Box>
        )}
        <Box backgroundColor="background" paddingBottom="m" paddingTop={isDesktop ? "m" : "none"}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: theme.spacing.m,
              gap: theme.spacing.s,
            }}
          >
            {FEED_TABS.map((tab) => {
              const isActive = activeTabLabel === tab.label;
              return (
                <Pressable
                  key={tab.label}
                  testID={`tab-${tab.label.replace(/\s+/g, "-").toLowerCase()}`}
                  onPress={() => {
                    router.setParams({
                      gender: tab.gender,
                      category: tab.category,
                      sale: tab.sale ? "true" : "",
                    });
                  }}
                >
                  <Box
                    paddingHorizontal="l"
                    paddingVertical="s"
                    borderRadius="m"
                    backgroundColor={isActive ? "muted" : "transparent"}
                    borderWidth={1}
                    borderColor={isActive ? "border" : "muted"}
                  >
                    <Text
                      variant="bodySemiBold"
                      fontSize={13}
                      color={isActive ? "foreground" : "mutedForeground"}
                    >
                      {tab.label}
                    </Text>
                  </Box>
                </Pressable>
              );
            })}
          </ScrollView>
        </Box>
        <Await state={query} fallback={<Skeleton />}>
          <Box flex={1} backgroundColor="background">
            <FlashList
              data={products}
              numColumns={cols}
              key={cols}
              masonry={true}
              optimizeItemArrangement={true}
              showsVerticalScrollIndicator={false}
              keyboardDismissMode="on-drag"
              overScrollMode="never"
              contentContainerStyle={{
                paddingHorizontal: theme.spacing.s,
                paddingBottom: theme.spacing.xl,
                flexGrow: 1,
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
              ListEmptyComponent={() => {
                if (query.isLoading || query.isRefetching) return null;
                return (
                  <Box flex={1} alignItems="center" justifyContent="center" paddingHorizontal="xl">
                    <Box alignItems="center" marginBottom="xl">
                      <VoidSvg width={200} height={150} style={{ marginBottom: 24 }} />
                    </Box>
                    <Text variant="header" textAlign="center" marginBottom="s">
                      No results
                    </Text>
                    <Text
                      variant="body"
                      color="mutedForeground"
                      textAlign="center"
                      lineHeight={22}
                      marginBottom="l"
                    >
                      Try clearing a filter.
                    </Text>
                    <TouchableOpacity
                      testID="clear-filters-btn"
                      onPress={() => {
                        router.setParams({
                          gender: userGender,
                          category: "All",
                          sale: "",
                        });
                      }}
                    >
                      <Box
                        backgroundColor="primary"
                        paddingHorizontal="xl"
                        paddingVertical="m"
                        borderRadius="m"
                      >
                        <Text variant="buttonLabel" color="primaryForeground">
                          Clear filters
                        </Text>
                      </Box>
                    </TouchableOpacity>
                  </Box>
                );
              }}
              ListFooterComponent={() => {
                if (!query.isFetchingNextPage) return null;
                return (
                  <Box flexDirection="row" paddingBottom="xl">
                    {Array.from({ length: cols }).map((_, i) => (
                      <Box key={i} flex={1} padding="s">
                        <Box width="100%" style={{ aspectRatio: 0.75 }} backgroundColor="muted">
                          <Shimmer width="100%" height="100%" borderRadius={0} />
                        </Box>
                        <Box paddingVertical="s" paddingHorizontal="xs">
                          <Shimmer height={12} width="40%" style={{ marginBottom: 8 }} />
                          <Shimmer height={14} width="80%" style={{ marginBottom: 8 }} />
                          <Shimmer height={14} width="30%" />
                        </Box>
                      </Box>
                    ))}
                  </Box>
                );
              }}
              onEndReached={() => {
                if (isFocused && query.hasNextPage && !query.isFetchingNextPage) {
                  query.fetchNextPage();
                }
              }}
              onEndReachedThreshold={0.5}
              renderItem={({ item }) => (
                <Box padding="s" testID={`product-card-${item.ID}`}>
                  <GestureDetector
                    gesture={Gesture.Tap()
                      .numberOfTaps(2)
                      .onEnd(() => likeProduct(item.ID.toString()))
                      .runOnJS(true)}
                  >
                    <Link
                      href={{
                        pathname: `/product/[id]`,
                        params: { id: item.ID.toString() },
                      }}
                      asChild
                    >
                      <ProductCard
                        id={item.ID.toString()}
                        image={item.Image}
                        title={item.Title}
                        price={item.Price}
                        currency={item.Currency}
                        brand={item.StoreName || item.Brand || item.StoreDomain}
                      />
                    </Link>
                  </GestureDetector>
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

  const data = Array.from({ length: 10 }, (_, i) => ({ id: i }));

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
            <Box padding="none" overflow="hidden" backgroundColor="transparent">
              <Box width="100%" style={{ aspectRatio: 0.75 }} backgroundColor="muted">
                <Shimmer width="100%" height="100%" borderRadius={0} />
              </Box>
              <Box paddingVertical="s" paddingHorizontal="xs">
                <Shimmer height={12} width="40%" style={{ marginBottom: 8 }} />
                <Shimmer height={14} width="80%" style={{ marginBottom: 8 }} />
                <Shimmer height={14} width="30%" />
              </Box>
            </Box>
          </Box>
        )}
      />
    </Box>
  );
}
