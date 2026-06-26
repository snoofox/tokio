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
import { useQuery } from "@tanstack/react-query";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { DesktopContainer } from "@/components/ui/container";
import { useAuth } from "@/ctx/auth";
import { ProductCard } from "@/components/ui/card";
import { Shimmer } from "@/components/ui/shimmer";
import getCurrencySymbol from "@/utils/symbol";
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

const SORT_OPTIONS = [
  { label: "Recommended", value: "relevance" },
  { label: "Price: Low to High", value: "price_asc" },
  { label: "Price: High to Low", value: "price_desc" },
  { label: "Newest Arrivals", value: "newest" },
] as const;

export default function Search() {
  const { user } = useAuth();
  const { cols, isDesktop, width: windowWidth } = useLayout();
  const theme = useTheme<Theme>();

  const inputRef = useRef<TextInput>(null);

  const params = useLocalSearchParams();

  const currencySymbol = React.useMemo(
    () => getCurrencySymbol(user?.Region || "INR"),
    [user?.Region],
  );

  const activeQuery = (params.q as string) || "";
  const selectedSort = (params.sort as string) || SORT_OPTIONS[0].value;
  const selectedMinPrice = parseInt(params.min_price as string) || 0;
  const selectedMaxPrice = parseInt(params.max_price as string) || 0;
  const selectedGender = (params.gender as string) || user?.Gender || "All";
  const selectedCategory = (params.category as string) || "All";

  const [draftFilters, setDraftFilters] = useState({
    sort: selectedSort,
    gender: selectedGender,
    category: selectedCategory,
    min_price: (params.min_price as string) || "",
    max_price: (params.max_price as string) || "",
  });

  const handleOpenFilters = () => {
    setDraftFilters({
      sort: selectedSort,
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
  ];
  const genders = ["All", "male", "female"];

  const [focused, setFocused] = useState(false);

  const queryParts = [`sort=${encodeURIComponent(selectedSort)}`];
  if (activeQuery.trim()) queryParts.push(`q=${encodeURIComponent(activeQuery.trim())}`);
  if (selectedMinPrice > 0) queryParts.push(`min_price=${selectedMinPrice}`);
  if (selectedMaxPrice > 0) queryParts.push(`max_price=${selectedMaxPrice}`);
  if (selectedGender) queryParts.push(`gender=${encodeURIComponent(selectedGender)}`);
  if (selectedCategory && selectedCategory !== "All")
    queryParts.push(`category=${encodeURIComponent(selectedCategory)}`);

  const hasActiveFilters =
    selectedMinPrice > 0 ||
    selectedMaxPrice > 0 ||
    selectedCategory !== "All" ||
    selectedGender !== (user?.Gender || "All") ||
    selectedSort !== "relevance";

  const shouldSearch = !!activeQuery.trim() || hasActiveFilters;

  const query = useQuery<{ products: SearchProduct[] }, AnyError>({
    queryKey: [`/search?${queryParts.join("&")}`],
    enabled: shouldSearch,
  });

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
                data={query.data?.products ?? []}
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
                }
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
                      sort: SORT_OPTIONS[0].value,
                      min_price: "",
                      max_price: "",
                      gender: defaultGender,
                      category: "All",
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
              Sort By
            </Text>
            <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
              {SORT_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.value}
                  onPress={() => setDraftFilters((prev) => ({ ...prev, sort: opt.value }))}
                >
                  <Box
                    paddingHorizontal="m"
                    paddingVertical="s"
                    borderRadius="full"
                    backgroundColor={draftFilters.sort === opt.value ? "primary" : "transparent"}
                    borderWidth={1}
                    borderColor={draftFilters.sort === opt.value ? "primary" : "muted"}
                  >
                    <Text
                      variant="captionSemiBold"
                      fontSize={13}
                      color={
                        draftFilters.sort === opt.value ? "primaryForeground" : "mutedForeground"
                      }
                    >
                      {opt.label}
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
