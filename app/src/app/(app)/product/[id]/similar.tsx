import React, { useState, useRef } from "react";
import { TouchableOpacity, Pressable, RefreshControl, TextInput } from "react-native";
import {
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetFooterProps,
} from "@gorhom/bottom-sheet";
import { useLayout } from "@/hooks/use-layout";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams, Link } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { DesktopContainer } from "@/components/ui/container";
import { useAuth } from "@/ctx/auth";
import { ProductCard } from "@/components/ui/card";
import { Shimmer } from "@/components/ui/shimmer";

import VoidSvg from "@/assets/svg/undraw_void_wez2.svg";
import Await from "@/components/ui/await";
import { AnyError } from "@/types/api";
import getCurrencySymbol from "@/utils/symbol";

interface SearchProduct {
  ID: number;
  Title: string;
  Brand: string;
  StoreName?: string;
  StoreDomain?: string;
  Price: string;
  Currency: string;
  Category: string;
  Fabric: string;
  Image: string;
}

export default function SimilarProducts() {
  const { user } = useAuth();
  const { cols } = useLayout();
  const theme = useTheme<Theme>();

  const params = useLocalSearchParams();
  const { id } = params;

  const selectedGender = (params.gender as string) || user?.Gender || "All";
  const selectedCategory = (params.category as string) || "All";
  const selectedMinPrice = (params.min_price as string) || "";
  const selectedMaxPrice = (params.max_price as string) || "";

  const [draftFilters, setDraftFilters] = useState({
    gender: selectedGender,
    category: selectedCategory,
    min_price: selectedMinPrice,
    max_price: selectedMaxPrice,
  });

  const currencySymbol = React.useMemo(
    () => getCurrencySymbol(user?.Region || "INR"),
    [user?.Region],
  );

  const handleOpenFilters = () => {
    setDraftFilters({
      gender: selectedGender,
      category: selectedCategory,
      min_price: selectedMinPrice,
      max_price: selectedMaxPrice,
    });
    filterSheetRef.current?.present();
  };

  const handleApplyFilters = () => {
    router.setParams(draftFilters);
    filterSheetRef.current?.dismiss();
  };

  const filterSheetRef = useRef<BottomSheetModal>(null);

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

  const queryParts: string[] = [];
  if (selectedGender) queryParts.push(`gender=${encodeURIComponent(selectedGender)}`);
  if (selectedCategory && selectedCategory !== "All")
    queryParts.push(`category=${encodeURIComponent(selectedCategory)}`);
  if (selectedMinPrice) queryParts.push(`min_price=${encodeURIComponent(selectedMinPrice)}`);
  if (selectedMaxPrice) queryParts.push(`max_price=${encodeURIComponent(selectedMaxPrice)}`);

  const queryString = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";

  const query = useInfiniteQuery<{ products: SearchProduct[]; next: boolean }, AnyError>({
    queryKey: [`/product/${id}/similar${queryString}`],
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.next ? allPages.length + 1 : undefined;
    },
  });

  const products = query.data?.pages?.flatMap((p) => p?.products ?? []) ?? [];

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right"]}
    >
      <Box flex={1} backgroundColor="background">
        <DesktopContainer>
          <Await state={query} fallback={<Skeleton />}>
            <>
              <Box paddingBottom="s" backgroundColor="background">
                <Box paddingHorizontal="m" style={{ paddingTop: 20 }}>
                  <Box flexDirection="row" gap="s" alignItems="center" marginBottom="m">
                    <TouchableOpacity
                      onPress={() => router.back()}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Box
                        width={40}
                        height={40}
                        borderRadius="full"
                        backgroundColor="card"
                        alignItems="center"
                        justifyContent="center"
                        style={{
                          shadowColor: "#000",
                          shadowOffset: { width: 0, height: 1 },
                          shadowOpacity: 0.1,
                          shadowRadius: 4,
                          elevation: 2,
                        }}
                      >
                        <MaterialIcons
                          name="arrow-back"
                          size={24}
                          color={theme.colors.foreground}
                        />
                      </Box>
                    </TouchableOpacity>

                    <Box flex={1} paddingLeft="s">
                      <Text variant="header" fontSize={20}>
                        More Like This
                      </Text>
                    </Box>

                    <TouchableOpacity onPress={handleOpenFilters}>
                      <Box
                        width={40}
                        height={40}
                        borderRadius="m"
                        backgroundColor="card"
                        borderWidth={1}
                        borderColor="muted"
                        alignItems="center"
                        justifyContent="center"
                      >
                        <MaterialIcons name="tune" size={22} color={theme.colors.foreground} />
                        {(selectedGender !== (user?.Gender || "All") ||
                          selectedCategory !== "All" ||
                          selectedMinPrice ||
                          selectedMaxPrice) && (
                          <Box
                            position="absolute"
                            top={6}
                            right={6}
                            width={8}
                            height={8}
                            borderRadius="full"
                            backgroundColor="primary"
                          />
                        )}
                      </Box>
                    </TouchableOpacity>
                  </Box>
                </Box>
              </Box>
              <FlashList
                data={products}
                renderItem={({ item }: { item: SearchProduct }) => (
                  <Box padding="s" flex={1}>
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
                numColumns={cols}
                key={cols}
                ListEmptyComponent={
                  <Box flex={1} alignItems="center" justifyContent="center" paddingHorizontal="xl">
                    <Box alignItems="center" marginBottom="xl">
                      <VoidSvg width={200} height={150} style={{ marginBottom: 24 }} />
                    </Box>
                    <Text variant="header" textAlign="center" marginBottom="s">
                      No similar products found
                    </Text>
                    <Text
                      variant="body"
                      color="mutedForeground"
                      textAlign="center"
                      lineHeight={22}
                      marginBottom="l"
                    >
                      Try removing some filters to see more items.
                    </Text>
                  </Box>
                }
                contentContainerStyle={{ flexGrow: 1, paddingBottom: 20 }}
                refreshControl={
                  <RefreshControl
                    refreshing={query.isRefetching}
                    onRefresh={query.refetch}
                    tintColor={theme.colors.primary}
                  />
                }
                onEndReached={() => {
                  if (query.hasNextPage && !query.isFetchingNextPage) {
                    query.fetchNextPage();
                  }
                }}
                onEndReachedThreshold={0.5}
              />
            </>
          </Await>
        </DesktopContainer>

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
                    const cleared = {
                      gender: defaultGender,
                      category: "All",
                      min_price: "",
                      max_price: "",
                    };
                    setDraftFilters((prev) => ({ ...prev, ...cleared }));
                    router.setParams(cleared);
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
                      Clear
                    </Text>
                  </Box>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleApplyFilters} style={{ flex: 1 }}>
                  <Box alignItems="center" padding="m" borderRadius="m" backgroundColor="primary">
                    <Text variant="bodyBold" color="primaryForeground">
                      Apply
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
                <Pressable
                  key={g}
                  onPress={() => setDraftFilters((prev) => ({ ...prev, gender: g }))}
                >
                  <Box
                    paddingHorizontal="m"
                    paddingVertical="s"
                    borderRadius="full"
                    backgroundColor={draftFilters.gender === g ? "primary" : "transparent"}
                    borderWidth={1}
                    borderColor={draftFilters.gender === g ? "primary" : "muted"}
                  >
                    <Text
                      variant="captionSemiBold"
                      fontSize={13}
                      textTransform="capitalize"
                      color={draftFilters.gender === g ? "primaryForeground" : "mutedForeground"}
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
                  onPress={() =>
                    setDraftFilters((prev) => ({ ...prev, category: c === "All" ? "All" : c }))
                  }
                >
                  <Box
                    paddingHorizontal="m"
                    paddingVertical="s"
                    borderRadius="full"
                    backgroundColor={draftFilters.category === c ? "primary" : "transparent"}
                    borderWidth={1}
                    borderColor={draftFilters.category === c ? "primary" : "muted"}
                  >
                    <Text
                      variant="captionSemiBold"
                      fontSize={13}
                      color={draftFilters.category === c ? "primaryForeground" : "mutedForeground"}
                    >
                      {c}
                    </Text>
                  </Box>
                </Pressable>
              ))}
            </Box>

            <Text variant="bodySemiBold" marginBottom="m" fontSize={13} color="mutedForeground">
              Price Range ({currencySymbol})
            </Text>
            <Box flexDirection="row" gap="s" marginBottom="l">
              <Box flex={1}>
                <TextInput
                  placeholder="Min"
                  keyboardType="numeric"
                  placeholderTextColor={theme.colors.mutedForeground}
                  value={draftFilters.min_price}
                  onChangeText={(val) => setDraftFilters((prev) => ({ ...prev, min_price: val }))}
                  style={{
                    backgroundColor: theme.colors.card,
                    borderWidth: 1,
                    borderColor: theme.colors.muted,
                    borderRadius: theme.borderRadii.m,
                    padding: theme.spacing.m,
                    color: theme.colors.foreground,
                    fontFamily: "Poppins_400Regular",
                  }}
                />
              </Box>
              <Box flex={1}>
                <TextInput
                  placeholder="Max"
                  keyboardType="numeric"
                  placeholderTextColor={theme.colors.mutedForeground}
                  value={draftFilters.max_price}
                  onChangeText={(val) => setDraftFilters((prev) => ({ ...prev, max_price: val }))}
                  style={{
                    backgroundColor: theme.colors.card,
                    borderWidth: 1,
                    borderColor: theme.colors.muted,
                    borderRadius: theme.borderRadii.m,
                    padding: theme.spacing.m,
                    color: theme.colors.foreground,
                    fontFamily: "Poppins_400Regular",
                  }}
                />
              </Box>
            </Box>
          </BottomSheetScrollView>
        </BottomSheetModal>
      </Box>
    </SafeAreaView>
  );
}

function Skeleton() {
  const { cols } = useLayout();
  const data = Array.from({ length: 8 }, (_, i) => ({ id: i }));

  return (
    <Box flex={1} backgroundColor="background" testID="search-skeleton">
      <FlashList
        data={data}
        numColumns={cols}
        key={cols}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 8,
          paddingTop: 8,
          paddingBottom: 100,
        }}
        keyExtractor={(item) => item.id.toString()}
        renderItem={() => (
          <Box flex={1} padding="s">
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
