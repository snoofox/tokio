import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  Pressable,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { router, useLocalSearchParams, Link } from "expo-router";
import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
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
    Price: string;
    Category: string;
    Fabric?: string;
    Image?: string;
  }[];
}

export default function Home() {
  const theme = useTheme<Theme>();
  const { cols, isDesktop, width: windowWidth } = useLayout();
  const isFocused = useIsFocused();
  const { user } = useAuth();

  const filterSheetRef = useRef<BottomSheetModal>(null);

  const { mutate: likeProduct } = useMutation({
    mutationFn: (productId: string) =>
      http.post("/event", { product_id: productId, action: "like" }),
    onError: () => toast.error("Failed to like product"),
  });

  const params = useLocalSearchParams();
  const selectedGender = (params.gender as string) || user?.Gender || "All";
  const selectedCategory = (params.category as string) || "All";
  const selectedMinPrice = parseInt(params.min_price as string) || 0;
  const selectedMaxPrice = parseInt(params.max_price as string) || 0;

  const [draftFilters, setDraftFilters] = useState({
    gender: selectedGender,
    category: selectedCategory,
    min_price: (params.min_price as string) || "",
    max_price: (params.max_price as string) || "",
  });

  const handleOpenFilters = () => {
    setDraftFilters({
      gender: selectedGender,
      category: selectedCategory,
      min_price: (params.min_price as string) || "",
      max_price: (params.max_price as string) || "",
    });
    filterSheetRef.current?.present();
  };

  const handleApplyFilters = () => {
    router.setParams(draftFilters);
    filterSheetRef.current?.dismiss();
  };

  const currencySymbol = React.useMemo(
    () => getCurrencySymbol(user?.Region || "INR"),
    [user?.Region],
  );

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
        {!isDesktop && (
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
              {"tokio"}
              <Text color="primary" style={{ fontSize: 36, lineHeight: 36 }}>
                {"."}
              </Text>
            </Text>
            <TouchableOpacity onPress={handleOpenFilters}>
              <Box width={40} height={40} justifyContent="center" alignItems="center">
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
        )}
        <Await state={query} fallback={<Skeleton />}>
          <Box flex={1} backgroundColor="background">
            {isDesktop && (
              <Box
                flexDirection="row"
                justifyContent="flex-end"
                alignItems="center"
                paddingHorizontal="m"
                paddingVertical="s"
              >
                <TouchableOpacity onPress={handleOpenFilters}>
                  <Box width={36} height={36} justifyContent="center" alignItems="center">
                    <Feather name="filter" size={18} color={theme.colors.foreground} />
                    {(selectedGender !== (user?.Gender || "All") ||
                      selectedCategory !== "All" ||
                      selectedMinPrice > 0 ||
                      selectedMaxPrice > 0) && (
                      <Box
                        position="absolute"
                        top={4}
                        right={4}
                        width={8}
                        height={8}
                        borderRadius="full"
                        backgroundColor="primary"
                        borderWidth={2}
                        borderColor="background"
                      />
                    )}
                  </Box>
                </TouchableOpacity>
              </Box>
            )}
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
                  <Box flex={1} alignItems="center" justifyContent="center" paddingHorizontal="xl">
                    <Box alignItems="center" marginBottom="xl">
                      <VoidSvg width={200} height={150} style={{ marginBottom: 24 }} />
                    </Box>
                    <Text variant="header" textAlign="center" marginBottom="s">
                      No results found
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
                    <TouchableOpacity
                      onPress={() => {
                        router.setParams({
                          gender: user?.Gender || "All",
                          category: "All",
                          min_price: "",
                          max_price: "",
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
                          Clear Filter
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
        <BottomSheetModal
          ref={filterSheetRef}
          index={0}
          enableDynamicSizing
          enablePanDownToClose
          detached={isDesktop}
          bottomInset={isDesktop ? 60 : 0}
          style={isDesktop ? { marginHorizontal: Math.max(0, (windowWidth - 600) / 2) } : undefined}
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
                    setDraftFilters(cleared);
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
