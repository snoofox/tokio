import React, { useState, useRef } from "react";
import { TextInput, TouchableOpacity, Pressable, RefreshControl } from "react-native";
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
import { useIsFocused } from "@react-navigation/native";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { DesktopContainer } from "@/components/ui/container";
import { useAuth } from "@/ctx/auth";
import { ProductCard } from "@/components/ui/card";
import { Shimmer } from "@/components/ui/shimmer";

import VoidSvg from "@/assets/svg/undraw_void_wez2.svg";
import WindowShoppingSvg from "@/assets/svg/undraw_window-shopping_9l2k.svg";
import Await from "@/components/ui/await";
import { AnyError } from "@/types/api";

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

interface Facet {
  name: string;
  count: number;
}

interface FacetsResponse {
  brands: Facet[];
  colors: Facet[];
  fabrics: Facet[];
  currencies: Facet[];
}

const SORT_OPTIONS = [
  { label: "Recommended", value: "relevance" },
  { label: "Price: Low to High", value: "price_asc" },
  { label: "Price: High to Low", value: "price_desc" },
  { label: "Newest Arrivals", value: "newest" },
] as const;

export default function Search() {
  const { user } = useAuth();
  const { cols, isDesktop, width: windowWidth } = useLayout();
  const isFocused = useIsFocused();
  const theme = useTheme<Theme>();

  const inputRef = useRef<TextInput>(null);

  const params = useLocalSearchParams();

  const activeQuery = (params.q as string) || "";
  const selectedSort = (params.sort as string) || SORT_OPTIONS[0].value;
  const selectedMinPrice = parseInt(params.min_price as string) || 0;
  const selectedMaxPrice = parseInt(params.max_price as string) || 0;
  const selectedGender = (params.gender as string) || user?.Gender || "All";
  const selectedCategory = (params.category as string) || "All";
  const selectedBrand = (params.brand as string) || "";
  const selectedColor = (params.color as string) || "";
  const selectedFabric = (params.fabric as string) || "";
  const selectedCurrency = (params.currency as string) || user?.Currency || "All";
  const selectedSale = (params.sale as string) === "true";

  const [draftFilters, setDraftFilters] = useState({
    sort: selectedSort,
    gender: selectedGender,
    category: selectedCategory,
    min_price: (params.min_price as string) || "",
    max_price: (params.max_price as string) || "",
    brand: selectedBrand,
    color: selectedColor,
    fabric: selectedFabric,
    currency: selectedCurrency,
    sale: selectedSale,
  });

  const [activeView, setActiveView] = useState<
    | "master"
    | "brands"
    | "colors"
    | "fabrics"
    | "currencies"
    | "category"
    | "gender"
    | "sort"
    | "price"
  >("master");

  const handleOpenFilters = () => {
    setDraftFilters({
      sort: selectedSort,
      gender: selectedGender,
      category: selectedCategory,
      min_price: (params.min_price as string) || "",
      max_price: (params.max_price as string) || "",
      brand: selectedBrand,
      color: selectedColor,
      fabric: selectedFabric,
      currency: selectedCurrency,
      sale: selectedSale,
    });
    setActiveView("master");
    filterSheetRef.current?.present();
  };

  const handleApplyFilters = () => {
    router.setParams({
      ...draftFilters,
      sale: draftFilters.sale ? "true" : "",
    });
    filterSheetRef.current?.dismiss();
  };

  const [inputText, setInputText] = useState("");
  const [hasDraft, setHasDraft] = useState(false);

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
    "Sets",
  ];
  const genders = ["All", "male", "female", "unisex", "kids"];

  const [focused, setFocused] = useState(false);

  const queryParts = [`sort=${encodeURIComponent(selectedSort)}`];
  if (activeQuery.trim()) queryParts.push(`q=${encodeURIComponent(activeQuery.trim())}`);
  if (selectedMinPrice > 0) queryParts.push(`min_price=${selectedMinPrice}`);
  if (selectedMaxPrice > 0) queryParts.push(`max_price=${selectedMaxPrice}`);
  if (selectedGender) queryParts.push(`gender=${encodeURIComponent(selectedGender)}`);
  if (selectedCategory && selectedCategory !== "All")
    queryParts.push(`category=${encodeURIComponent(selectedCategory)}`);
  if (selectedBrand) queryParts.push(`brand=${encodeURIComponent(selectedBrand)}`);
  if (selectedColor) queryParts.push(`color=${encodeURIComponent(selectedColor)}`);
  if (selectedFabric) queryParts.push(`fabric=${encodeURIComponent(selectedFabric)}`);
  if (selectedCurrency && selectedCurrency !== "All")
    queryParts.push(`currency=${encodeURIComponent(selectedCurrency)}`);
  if (selectedSale) queryParts.push(`sale=true`);

  const hasActiveFilters =
    selectedMinPrice > 0 ||
    selectedMaxPrice > 0 ||
    selectedCategory !== "All" ||
    selectedGender !== (user?.Gender || "All") ||
    selectedBrand !== "" ||
    selectedColor !== "" ||
    selectedFabric !== "" ||
    selectedCurrency !== (user?.Currency || "All") ||
    selectedSale ||
    selectedSort !== "relevance";

  const shouldSearch = !!activeQuery.trim() || hasActiveFilters;

  const query = useInfiniteQuery<
    { products: SearchProduct[]; facets: FacetsResponse; next: boolean },
    AnyError
  >({
    queryKey: [`/search?${queryParts.join("&")}`],
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.next ? all.length + 1 : undefined),
    enabled: shouldSearch,
  });

  const products = query.data?.pages.flatMap((p) => p.products) ?? [];
  const facets = query.data?.pages[0]?.facets;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right"]}
    >
      <Box flex={1} backgroundColor="background">
        <DesktopContainer>
          <Box paddingBottom="s" backgroundColor="background">
            <Box paddingHorizontal="m" style={{ paddingTop: 20 }}>
              <Box flexDirection="row" gap="s" alignItems="center" marginBottom="m">
                <Box flex={1}>
                  <Box
                    flexDirection="row"
                    alignItems="center"
                    backgroundColor="card"
                    borderWidth={1}
                    borderRadius="m"
                    height={48}
                    paddingHorizontal="m"
                    borderColor={focused ? "primary" : "muted"}
                  >
                    <MaterialIcons name="search" size={20} color={theme.colors.mutedForeground} />
                    <TextInput
                      ref={inputRef}
                      style={{
                        flex: 1,
                        marginLeft: 10,
                        fontSize: 16,
                        fontFamily: "Poppins_400Regular",
                        color: theme.colors.foreground,
                        height: "100%",
                        paddingVertical: 0,
                        includeFontPadding: false,
                        textAlignVertical: "center",
                      }}
                      placeholder="Search products..."
                      placeholderTextColor={theme.colors.mutedForeground}
                      key={activeQuery}
                      defaultValue={activeQuery}
                      onChangeText={(v) => {
                        setInputText(v);
                        const next = v.length > 0;
                        if (next !== hasDraft) setHasDraft(next);
                      }}
                      onSubmitEditing={() => {
                        router.setParams({ q: inputText.trim() });
                      }}
                      returnKeyType="search"
                      onFocus={() => setFocused(true)}
                      onBlur={() => setFocused(false)}
                    />
                    {hasDraft && (
                      <TouchableOpacity
                        onPress={() => {
                          setHasDraft(false);
                          router.setParams({ q: "" });
                          inputRef.current?.focus();
                        }}
                        hitSlop={8}
                      >
                        <MaterialIcons
                          name="cancel"
                          size={18}
                          color={theme.colors.mutedForeground}
                        />
                      </TouchableOpacity>
                    )}
                  </Box>
                </Box>

                <TouchableOpacity onPress={handleOpenFilters}>
                  <Box
                    width={48}
                    height={48}
                    borderRadius="m"
                    backgroundColor="card"
                    borderWidth={1}
                    borderColor="muted"
                    alignItems="center"
                    justifyContent="center"
                  >
                    <MaterialIcons name="tune" size={22} color={theme.colors.foreground} />
                    {(selectedMinPrice > 0 ||
                      selectedSort !== "relevance" ||
                      selectedGender !== (user?.Gender || "All") ||
                      selectedCurrency !== (user?.Currency || "All") ||
                      selectedCategory !== "All") && (
                      <Box
                        position="absolute"
                        top={8}
                        right={8}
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
          {shouldSearch ? (
            <Await state={query} fallback={<Skeleton />}>
              <FlashList
                data={products}
                keyExtractor={(item) => item.ID.toString()}
                renderItem={({ item }: { item: SearchProduct }) => (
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
                numColumns={cols}
                key={cols}
                ListEmptyComponent={
                  !query.isFetchingNextPage && products.length === 0 ? (
                    <Box
                      flex={1}
                      alignItems="center"
                      justifyContent="center"
                      paddingHorizontal="xl"
                    >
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
                        Try changing your words or removing some filters to see more items.
                      </Text>
                    </Box>
                  ) : null
                }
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
                contentContainerStyle={{ flexGrow: 1, paddingBottom: 20 }}
                refreshControl={
                  <RefreshControl
                    refreshing={query.isRefetching}
                    onRefresh={query.refetch}
                    tintColor={theme.colors.primary}
                  />
                }
              />
            </Await>
          ) : (
            <FlashList
              data={[]}
              renderItem={() => null}
              ListEmptyComponent={
                <Box flex={1} alignItems="center" justifyContent="center" paddingHorizontal="xl">
                  <WindowShoppingSvg width={220} height={160} style={{ marginBottom: 32 }} />
                  <Text variant="header" textAlign="center" marginBottom="s">
                    Find your next look
                  </Text>
                  <Text variant="body" color="mutedForeground" textAlign="center" lineHeight={22}>
                    Search for specific items or brands.
                  </Text>
                </Box>
              }
              contentContainerStyle={{ flexGrow: 1, paddingBottom: 20 }}
            />
          )}
        </DesktopContainer>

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
                paddingHorizontal="l"
                paddingVertical="m"
                backgroundColor="background"
                style={{
                  borderTopWidth: 1,
                  borderColor: theme.colors.muted,
                }}
              >
                <TouchableOpacity
                  onPress={() => {
                    const defaultGender = user?.Gender || "All";
                    const cleared = {
                      sort: SORT_OPTIONS[0].value,
                      min_price: "",
                      max_price: "",
                      gender: defaultGender,
                      category: "All",
                      brand: "",
                      color: "",
                      fabric: "",
                      currency: user?.Currency || "All",
                      sale: false,
                    };
                    setDraftFilters(cleared);
                    router.setParams({
                      ...cleared,
                      sale: "",
                    });
                    filterSheetRef.current?.dismiss();
                  }}
                  style={{ justifyContent: "center", paddingRight: 24 }}
                >
                  <Text variant="bodySemiBold" color="mutedForeground">
                    Clear all
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleApplyFilters} style={{ flex: 1 }}>
                  <Box
                    alignItems="center"
                    padding="m"
                    borderRadius="m"
                    backgroundColor="foreground"
                  >
                    <Text variant="bodyBold" color="background">
                      Show Results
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
            {(() => {
              const renderOption = (
                label: string,
                value: string,
                currentValue: string,
                onSelect: (v: string) => void,
              ) => {
                const isSelected = currentValue === value;
                return (
                  <Pressable
                    key={value}
                    onPress={() => onSelect(isSelected ? (value === "All" ? "All" : "") : value)}
                  >
                    <Box
                      paddingVertical="m"
                      flexDirection="row"
                      justifyContent="space-between"
                      alignItems="center"
                    >
                      <Text
                        variant={isSelected ? "bodyBold" : "body"}
                        fontSize={16}
                        textTransform={
                          label === value &&
                          ["male", "female", "unisex", "kids", "All"].includes(value)
                            ? "capitalize"
                            : "none"
                        }
                        color={isSelected ? "foreground" : "mutedForeground"}
                      >
                        {label}
                      </Text>
                      {isSelected && (
                        <Box width={8} height={8} backgroundColor="foreground" borderRadius="s" />
                      )}
                    </Box>
                  </Pressable>
                );
              };

              if (activeView === "master") {
                return (
                  <Box>
                    <Text variant="header" fontSize={24} marginBottom="l">
                      Filters
                    </Text>

                    <Pressable onPress={() => setDraftFilters((p) => ({ ...p, sale: !p.sale }))}>
                      <Box
                        flexDirection="row"
                        justifyContent="space-between"
                        alignItems="center"
                        paddingVertical="m"
                      >
                        <Text
                          variant={draftFilters.sale ? "bodyBold" : "bodySemiBold"}
                          fontSize={16}
                          color={draftFilters.sale ? "primary" : "foreground"}
                        >
                          Sale
                        </Text>
                        <Box flexDirection="row" alignItems="center">
                          {draftFilters.sale && (
                            <Box width={8} height={8} backgroundColor="primary" borderRadius="s" />
                          )}
                        </Box>
                      </Box>
                    </Pressable>

                    <Pressable onPress={() => setActiveView("sort")}>
                      <Box
                        flexDirection="row"
                        justifyContent="space-between"
                        alignItems="center"
                        paddingVertical="m"
                      >
                        <Text variant="bodySemiBold" fontSize={16}>
                          Sort By
                        </Text>
                        <Box flexDirection="row" alignItems="center">
                          <Text color="mutedForeground" marginRight="s">
                            {SORT_OPTIONS.find((o) => o.value === draftFilters.sort)?.label}
                          </Text>
                          <MaterialIcons
                            name="arrow-forward-ios"
                            size={14}
                            color={theme.colors.mutedForeground}
                          />
                        </Box>
                      </Box>
                    </Pressable>

                    <Pressable onPress={() => setActiveView("gender")}>
                      <Box
                        flexDirection="row"
                        justifyContent="space-between"
                        alignItems="center"
                        paddingVertical="m"
                      >
                        <Text variant="bodySemiBold" fontSize={16}>
                          Gender
                        </Text>
                        <Box flexDirection="row" alignItems="center">
                          <Text color="mutedForeground" marginRight="s" textTransform="capitalize">
                            {draftFilters.gender}
                          </Text>
                          <MaterialIcons
                            name="arrow-forward-ios"
                            size={14}
                            color={theme.colors.mutedForeground}
                          />
                        </Box>
                      </Box>
                    </Pressable>

                    <Pressable onPress={() => setActiveView("category")}>
                      <Box
                        flexDirection="row"
                        justifyContent="space-between"
                        alignItems="center"
                        paddingVertical="m"
                      >
                        <Text variant="bodySemiBold" fontSize={16}>
                          Category
                        </Text>
                        <Box flexDirection="row" alignItems="center">
                          {draftFilters.category !== "All" && (
                            <Text color="foreground" marginRight="s">
                              {draftFilters.category}
                            </Text>
                          )}
                          <MaterialIcons
                            name="arrow-forward-ios"
                            size={14}
                            color={theme.colors.mutedForeground}
                          />
                        </Box>
                      </Box>
                    </Pressable>

                    <Pressable onPress={() => setActiveView("price")}>
                      <Box
                        flexDirection="row"
                        justifyContent="space-between"
                        alignItems="center"
                        paddingVertical="m"
                      >
                        <Text variant="bodySemiBold" fontSize={16}>
                          Price Range
                        </Text>
                        <Box flexDirection="row" alignItems="center">
                          {(draftFilters.min_price || draftFilters.max_price) && (
                            <Text color="foreground" marginRight="s">
                              {draftFilters.min_price || "0"} - {draftFilters.max_price || "Any"}
                            </Text>
                          )}
                          <MaterialIcons
                            name="arrow-forward-ios"
                            size={14}
                            color={theme.colors.mutedForeground}
                          />
                        </Box>
                      </Box>
                    </Pressable>

                    {facets?.brands && facets.brands.length > 0 && (
                      <Pressable onPress={() => setActiveView("brands")}>
                        <Box
                          flexDirection="row"
                          justifyContent="space-between"
                          alignItems="center"
                          paddingVertical="m"
                        >
                          <Text variant="bodySemiBold" fontSize={16}>
                            Brand
                          </Text>
                          <Box flexDirection="row" alignItems="center">
                            {draftFilters.brand && (
                              <Text color="foreground" marginRight="s">
                                {draftFilters.brand}
                              </Text>
                            )}
                            <MaterialIcons
                              name="arrow-forward-ios"
                              size={14}
                              color={theme.colors.mutedForeground}
                            />
                          </Box>
                        </Box>
                      </Pressable>
                    )}

                    {facets?.colors && facets.colors.length > 0 && (
                      <Pressable onPress={() => setActiveView("colors")}>
                        <Box
                          flexDirection="row"
                          justifyContent="space-between"
                          alignItems="center"
                          paddingVertical="m"
                        >
                          <Text variant="bodySemiBold" fontSize={16}>
                            Color
                          </Text>
                          <Box flexDirection="row" alignItems="center">
                            {draftFilters.color && (
                              <Text color="foreground" marginRight="s">
                                {draftFilters.color}
                              </Text>
                            )}
                            <MaterialIcons
                              name="arrow-forward-ios"
                              size={14}
                              color={theme.colors.mutedForeground}
                            />
                          </Box>
                        </Box>
                      </Pressable>
                    )}

                    {facets?.fabrics && facets.fabrics.length > 0 && (
                      <Pressable onPress={() => setActiveView("fabrics")}>
                        <Box
                          flexDirection="row"
                          justifyContent="space-between"
                          alignItems="center"
                          paddingVertical="m"
                        >
                          <Text variant="bodySemiBold" fontSize={16}>
                            Fabric
                          </Text>
                          <Box flexDirection="row" alignItems="center">
                            {draftFilters.fabric && (
                              <Text color="foreground" marginRight="s">
                                {draftFilters.fabric}
                              </Text>
                            )}
                            <MaterialIcons
                              name="arrow-forward-ios"
                              size={14}
                              color={theme.colors.mutedForeground}
                            />
                          </Box>
                        </Box>
                      </Pressable>
                    )}

                    <Pressable onPress={() => setActiveView("currencies")}>
                      <Box
                        flexDirection="row"
                        justifyContent="space-between"
                        alignItems="center"
                        paddingVertical="m"
                      >
                        <Text variant="bodySemiBold" fontSize={16}>
                          Currency
                        </Text>
                        <Box flexDirection="row" alignItems="center">
                          {draftFilters.currency !== "All" && (
                            <Text color="foreground" marginRight="s">
                              {draftFilters.currency}
                            </Text>
                          )}
                          <MaterialIcons
                            name="arrow-forward-ios"
                            size={14}
                            color={theme.colors.mutedForeground}
                          />
                        </Box>
                      </Box>
                    </Pressable>
                  </Box>
                );
              }

              return (
                <Box>
                  <TouchableOpacity onPress={() => setActiveView("master")}>
                    <Box flexDirection="row" alignItems="center" marginBottom="l">
                      <MaterialIcons
                        name="arrow-back-ios"
                        size={20}
                        color={theme.colors.foreground}
                      />
                      <Text
                        variant="header"
                        fontSize={20}
                        marginLeft="m"
                        style={{ textTransform: "capitalize" }}
                      >
                        {activeView}
                      </Text>
                    </Box>
                  </TouchableOpacity>

                  {activeView === "sort" && (
                    <Box>
                      {SORT_OPTIONS.map((opt) =>
                        renderOption(opt.label, opt.value, draftFilters.sort, (v) =>
                          setDraftFilters((p) => ({ ...p, sort: v })),
                        ),
                      )}
                    </Box>
                  )}

                  {activeView === "gender" && (
                    <Box>
                      {genders.map((g) =>
                        renderOption(g, g, draftFilters.gender, (v) =>
                          setDraftFilters((p) => ({ ...p, gender: v || "All" })),
                        ),
                      )}
                    </Box>
                  )}

                  {activeView === "category" && (
                    <Box>
                      {categories.map((c) =>
                        renderOption(c, c, draftFilters.category, (v) =>
                          setDraftFilters((p) => ({ ...p, category: v || "All" })),
                        ),
                      )}
                    </Box>
                  )}

                  {activeView === "price" && (
                    <Box flexDirection="row" gap="s">
                      <Box flex={1}>
                        <TextInput
                          placeholder="Min"
                          keyboardType="numeric"
                          placeholderTextColor={theme.colors.mutedForeground}
                          value={draftFilters.min_price}
                          onChangeText={(val) =>
                            setDraftFilters((prev) => ({ ...prev, min_price: val }))
                          }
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
                          onChangeText={(val) =>
                            setDraftFilters((prev) => ({ ...prev, max_price: val }))
                          }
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
                  )}

                  {activeView === "brands" && (
                    <Box>
                      {renderOption("All Brands", "", draftFilters.brand, (v) =>
                        setDraftFilters((p) => ({ ...p, brand: v })),
                      )}
                      {facets?.brands?.map((f) =>
                        renderOption(`${f.name} (${f.count})`, f.name, draftFilters.brand, (v) =>
                          setDraftFilters((p) => ({ ...p, brand: v })),
                        ),
                      )}
                    </Box>
                  )}

                  {activeView === "colors" && (
                    <Box>
                      {renderOption("All Colors", "", draftFilters.color, (v) =>
                        setDraftFilters((p) => ({ ...p, color: v })),
                      )}
                      {facets?.colors?.map((f) =>
                        renderOption(`${f.name} (${f.count})`, f.name, draftFilters.color, (v) =>
                          setDraftFilters((p) => ({ ...p, color: v })),
                        ),
                      )}
                    </Box>
                  )}

                  {activeView === "fabrics" && (
                    <Box>
                      {renderOption("All Fabrics", "", draftFilters.fabric, (v) =>
                        setDraftFilters((p) => ({ ...p, fabric: v })),
                      )}
                      {facets?.fabrics?.map((f) =>
                        renderOption(`${f.name} (${f.count})`, f.name, draftFilters.fabric, (v) =>
                          setDraftFilters((p) => ({ ...p, fabric: v })),
                        ),
                      )}
                    </Box>
                  )}

                  {activeView === "currencies" && (
                    <Box>
                      {renderOption("All Currencies", "All", draftFilters.currency, (v) =>
                        setDraftFilters((p) => ({ ...p, currency: v || "All" })),
                      )}
                      {draftFilters.currency !== "All" &&
                        !facets?.currencies?.some((f) => f.name === draftFilters.currency) &&
                        renderOption(
                          `${draftFilters.currency} (0)`,
                          draftFilters.currency,
                          draftFilters.currency,
                          (v) => setDraftFilters((p) => ({ ...p, currency: v || "All" })),
                        )}
                      {facets?.currencies?.map((f) =>
                        renderOption(`${f.name} (${f.count})`, f.name, draftFilters.currency, (v) =>
                          setDraftFilters((p) => ({ ...p, currency: v || "All" })),
                        ),
                      )}
                    </Box>
                  )}
                </Box>
              );
            })()}
          </BottomSheetScrollView>
        </BottomSheetModal>
      </Box>
    </SafeAreaView>
  );
}

function Skeleton() {
  const { cols } = useLayout();

  const data = Array.from({ length: 10 }, (_, i) => ({ id: i }));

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
