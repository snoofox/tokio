import React, { useRef } from "react";
import { ActivityIndicator, RefreshControl, TouchableOpacity, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { router, useLocalSearchParams, Link } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { AnyError } from "@/types/api";
import { Shimmer } from "@/components/ui/shimmer";
import { DesktopContainer } from "@/components/ui/container";
import { ProductCard } from "@/components/ui/card";
import { useAuth } from "@/ctx/auth";
import { Feather } from "@expo/vector-icons";
import {
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetFooterProps,
} from "@gorhom/bottom-sheet";

import { useLayout } from "@/hooks/use-layout";
import Await from "@/components/ui/await";
import getCurrencySymbol from "@/utils/symbol";

const getPriceRanges = (symbol: string) =>
  [
    { label: "Any Price", min: 0, max: 0 },
    { label: `Under ${symbol}1,000`, min: 0, max: 1000 },
    { label: `${symbol}1,000 - ${symbol}3,000`, min: 1000, max: 3000 },
    { label: `${symbol}3,000 - ${symbol}10,000`, min: 3000, max: 10000 },
    { label: `${symbol}10,000+`, min: 10000, max: 0 },
  ] as const;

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
  const { user } = useAuth();

  const filterSheetRef = useRef<BottomSheetModal>(null);

  const params = useLocalSearchParams();
  const selectedGender = (params.gender as string) || user?.Gender || "All";
  const selectedCategory = (params.category as string) || "All";
  const selectedMinPrice = parseInt(params.min_price as string) || 0;
  const selectedMaxPrice = parseInt(params.max_price as string) || 0;

  const currencySymbol = React.useMemo(
    () => getCurrencySymbol(user?.Region || "INR"),
    [user?.Region],
  );
  const PRICE_RANGES = React.useMemo(() => getPriceRanges(currencySymbol), [currencySymbol]);

  const categories = [
    "All",
    "Tops",
    "Bottoms",
    "Dresses",
    "Outerwear",
    "Footwear",
    "Bags",
    "Jewellery",
    "Headwear",
    "Activewear",
    "Ethnicwear",
    "Innerwear",
    "Accessories",
  ];
  const genders = ["All", "male", "female"];

  const queryParts = [];
  if (selectedGender) queryParts.push(`gender=${encodeURIComponent(selectedGender)}`);
  if (selectedCategory && selectedCategory !== "All")
    queryParts.push(`category=${encodeURIComponent(selectedCategory)}`);
  if (selectedMinPrice > 0) queryParts.push(`min_price=${selectedMinPrice}`);
  if (selectedMaxPrice > 0) queryParts.push(`max_price=${selectedMaxPrice}`);
  const qs = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";

  const query = useInfiniteQuery<FeedResponse, AnyError>({
    queryKey: [`/feed${qs}`],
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
        <Box
          flexDirection="row"
          alignItems="center"
          justifyContent="space-between"
          paddingHorizontal="m"
          paddingTop="m"
          paddingBottom="s"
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
            tokio
            <Text color="primary" style={{ fontSize: 36, lineHeight: 36 }}>
              .
            </Text>
          </Text>
          <TouchableOpacity onPress={() => filterSheetRef.current?.present()}>
            <Box padding="s" justifyContent="center" alignItems="center">
              <Feather name="filter" size={20} color={theme.colors.foreground} />
              {(selectedGender !== (user?.Gender || "All") || 
                selectedCategory !== "All" || 
                selectedMinPrice > 0 || 
                selectedMaxPrice > 0) && (
                <Box
                  position="absolute"
                  top={6}
                  right={6}
                  width={10}
                  height={10}
                  borderRadius="full"
                  backgroundColor="primary"
                  borderWidth={2}
                  borderColor="background"
                />
              )}
            </Box>
          </TouchableOpacity>
        </Box>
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
                  <Box flex={1} padding="xl" alignItems="center" justifyContent="center">
                    <Feather name="search" size={48} color={theme.colors.mutedForeground} />
                    <Text variant="subheader" marginTop="m" marginBottom="s">
                      No products found
                    </Text>
                    <Text
                      variant="body"
                      color="mutedForeground"
                      textAlign="center"
                      marginBottom="l"
                    >
                      Try adjusting your filters to see more results.
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        router.setParams({ gender: user?.Gender || "All", category: "All" });
                      }}
                    >
                      <Box
                        backgroundColor="primary"
                        paddingHorizontal="xl"
                        paddingVertical="m"
                        borderRadius="m"
                      >
                        <Text variant="buttonLabel" color="primaryForeground">
                          Clear Filters
                        </Text>
                      </Box>
                    </TouchableOpacity>
                  </Box>
                );
              }}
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
                </Box>
              )}
            />
          </Box>
        </Await>
        <BottomSheetModal
          ref={filterSheetRef}
          index={0}
          enableDynamicSizing
          enablePanDownToClose
          backdropComponent={(props) => (
            <BottomSheetBackdrop
              {...props}
              disappearsOnIndex={-1}
              appearsOnIndex={0}
              opacity={0.5}
            />
          )}
          backgroundStyle={{ backgroundColor: theme.colors.background }}
          handleIndicatorStyle={{ backgroundColor: theme.colors.muted }}
          footerComponent={(props: BottomSheetFooterProps) => (
            <BottomSheetFooter {...props}>
              <Box
                flexDirection="row"
                gap="m"
                paddingHorizontal="l"
                paddingVertical="m"
                borderTopWidth={1}
                borderColor="muted"
                backgroundColor="background"
              >
                <TouchableOpacity
                  onPress={() => {
                    const defaultGender = user?.Gender || "All";
                    router.setParams({ 
                      gender: defaultGender, 
                      category: "All",
                      min_price: "",
                      max_price: ""
                    });
                    filterSheetRef.current?.dismiss();
                  }}
                  style={{ flex: 1 }}
                >
                  <Box
                    alignItems="center"
                    padding="m"
                    borderRadius="m"
                    borderWidth={1}
                    borderColor="muted"
                  >
                    <Text variant="bodySemiBold" color="mutedForeground">
                      Clear Filters
                    </Text>
                  </Box>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => filterSheetRef.current?.dismiss()}
                  style={{ flex: 1 }}
                >
                  <Box alignItems="center" padding="m" borderRadius="m" backgroundColor="primary">
                    <Text variant="bodyBold" color="primaryForeground">
                      Close
                    </Text>
                  </Box>
                </TouchableOpacity>
              </Box>
            </BottomSheetFooter>
          )}
        >
          <BottomSheetScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: theme.spacing.l, paddingBottom: 100 }}
          >
            <Text variant="bodySemiBold" marginBottom="m" fontSize={13} color="mutedForeground">
              Gender
            </Text>
            <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
              {genders.map((g) => (
                <Pressable key={g} onPress={() => router.setParams({ gender: g })}>
                  <Box
                    paddingHorizontal="m"
                    paddingVertical="s"
                    borderRadius="full"
                    backgroundColor={selectedGender === g ? "primary" : "transparent"}
                    borderWidth={1}
                    borderColor={selectedGender === g ? "primary" : "muted"}
                  >
                    <Text
                      variant="captionSemiBold"
                      fontSize={13}
                      textTransform="capitalize"
                      color={selectedGender === g ? "primaryForeground" : "mutedForeground"}
                    >
                      {g}
                    </Text>
                  </Box>
                </Pressable>
              ))}
            </Box>
            <Text variant="bodySemiBold" marginBottom="m" fontSize={13} color="mutedForeground">
              Category
            </Text>
            <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
              {categories.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => router.setParams({ category: c === "All" ? "" : c })}
                >
                  <Box
                    paddingHorizontal="m"
                    paddingVertical="s"
                    borderRadius="full"
                    backgroundColor={selectedCategory === c ? "primary" : "transparent"}
                    borderWidth={1}
                    borderColor={selectedCategory === c ? "primary" : "muted"}
                  >
                    <Text
                      variant="captionSemiBold"
                      fontSize={13}
                      color={selectedCategory === c ? "primaryForeground" : "mutedForeground"}
                    >
                      {c}
                    </Text>
                  </Box>
                </Pressable>
              ))}
            </Box>

            <Text variant="bodySemiBold" marginBottom="m" fontSize={13} color="mutedForeground">
              Price Range
            </Text>
            <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
              {PRICE_RANGES.map((r) => (
                <Pressable
                  key={r.label}
                  onPress={() =>
                    router.setParams({
                      min_price: r.min > 0 ? r.min.toString() : "",
                      max_price: r.max > 0 ? r.max.toString() : "",
                    })
                  }
                >
                  <Box
                    paddingHorizontal="m"
                    paddingVertical="s"
                    borderRadius="full"
                    backgroundColor={
                      selectedMinPrice === r.min && selectedMaxPrice === r.max
                        ? "primary"
                        : "transparent"
                    }
                    borderWidth={1}
                    borderColor={
                      selectedMinPrice === r.min && selectedMaxPrice === r.max ? "primary" : "muted"
                    }
                  >
                    <Text
                      variant="captionSemiBold"
                      fontSize={13}
                      color={
                        selectedMinPrice === r.min && selectedMaxPrice === r.max
                          ? "primaryForeground"
                          : "mutedForeground"
                      }
                    >
                      {r.label}
                    </Text>
                  </Box>
                </Pressable>
              ))}
            </Box>
          </BottomSheetScrollView>
        </BottomSheetModal>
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
