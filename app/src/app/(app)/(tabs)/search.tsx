import React, { useState, useCallback, useRef } from "react";
import {
  TextInput,
  TouchableOpacity,
  ScrollView,
  Pressable,
  Modal,
  RefreshControl,
} from "react-native";
import { useLayout } from "@/hooks/use-layout";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { DesktopContainer } from "@/components/ui/container";
import { useAuth } from "@/ctx/auth";
import { Paywall } from "@/components/ui/paywall";
import { ProductCard } from "@/components/ui/card";
import VoidSvg from "@/assets/svg/undraw_void_wez2.svg";
import { Shimmer } from "@/components/ui/shimmer";
import WindowShoppingSvg from "@/assets/svg/undraw_window-shopping_9l2k.svg";
import http from "@/libs/http";

const SORT_OPTIONS = [
  { label: "Recommended", value: "relevance" },
  { label: "Price: Low to High", value: "price_asc" },
  { label: "Price: High to Low", value: "price_desc" },
  { label: "Newest Arrivals", value: "newest" },
] as const;

type SortOption = (typeof SORT_OPTIONS)[number];

const getCurrencySymbol = (currency: string) => {
  switch (currency) {
    case "INR":
      return "₹";
    case "USD":
      return "$";
    case "EUR":
      return "€";
    case "GBP":
      return "£";
    case "JPY":
      return "¥";
    default:
      return currency;
  }
};

const getPriceRanges = (symbol: string) =>
  [
    { label: "Any Price", min: 0, max: 0 },
    { label: `Under ${symbol}1,000`, min: 0, max: 1000 },
    { label: `${symbol}1,000 - ${symbol}3,000`, min: 1000, max: 3000 },
    { label: `${symbol}3,000 - ${symbol}10,000`, min: 3000, max: 10000 },
    { label: `Luxury (${symbol}10,000+)`, min: 10000, max: 0 },
  ] as const;

type PriceRange = ReturnType<typeof getPriceRanges>[number];

interface Product {
  ID: number;
  Title: string;
  Brand: string;
  Price: string;
  Currency: string;
  Category: string;
  Fabric: string;
  Image: string;
}

const FilterChip = ({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) => (
  <Pressable onPress={onPress}>
    <Box
      paddingHorizontal="m"
      paddingVertical="s"
      borderRadius="full"
      backgroundColor={selected ? "primary" : "transparent"}
      borderWidth={1}
      borderColor={selected ? "primary" : "muted"}
    >
      <Text
        variant="captionSemiBold"
        fontSize={13}
        color={selected ? "primaryForeground" : "mutedForeground"}
      >
        {label}
      </Text>
    </Box>
  </Pressable>
);

export default function Search() {
  const { user } = useAuth();
  const theme = useTheme<Theme>();
  const { cols } = useLayout();

  const inputRef = useRef<TextInput>(null);

  const [inputText, setInputText] = useState("");
  const [hasDraft, setHasDraft] = useState(false);

  const currencySymbol = React.useMemo(
    () => getCurrencySymbol(user?.Region || "INR"),
    [user?.Region],
  );
  const PRICE_RANGES = React.useMemo(() => getPriceRanges(currencySymbol), [currencySymbol]);

  const [activeQuery, setActiveQuery] = useState("");
  const [selectedPriceRange, setSelectedPriceRange] = useState<PriceRange>(PRICE_RANGES[0]);
  const [selectedSort, setSelectedSort] = useState<SortOption>(SORT_OPTIONS[0]);
  const [filterVisible, setFilterVisible] = useState(false);

  const [showPaywall, setShowPaywall] = useState(false);
  const [focused, setFocused] = useState(false);

  const {
    data: searchData,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery<{ products: Product[] }>({
    queryKey: [
      "search",
      activeQuery,
      selectedSort.value,
      selectedPriceRange.min,
      selectedPriceRange.max,
      user?.Gender,
    ],
    queryFn: async () => {
      const trimmedQuery = activeQuery.trim();
      if (!trimmedQuery) return { products: [] };

      const query: Record<string, string> = {
        sort: selectedSort.value,
        q: trimmedQuery,
      };
      if (selectedPriceRange.min > 0) query.min_price = selectedPriceRange.min.toString();
      if (selectedPriceRange.max > 0) query.max_price = selectedPriceRange.max.toString();
      if (user?.Gender) query.gender = user.Gender;

      try {
        const { data } = await http.get("/search", {
          params: query,
        });
        return {
          products: (data.products as Product[]) || [],
        };
      } catch (err) {
        if (err instanceof AxiosError && err.response?.status === 429) {
          setShowPaywall(true);
          return { products: [] };
        }
        throw err;
      }
    },
    enabled: !!activeQuery.trim(),
    retry: false,
  });

  const products = showPaywall ? [] : (searchData?.products ?? []);

  const commitSearch = useCallback(() => {
    setActiveQuery(inputText.trim());
  }, [inputText]);

  const clearInput = useCallback(() => {
    setInputText("");
    setHasDraft(false);
    setActiveQuery("");
    inputRef.current?.focus();
  }, []);

  const handleClearFilters = useCallback(() => {
    setSelectedPriceRange(PRICE_RANGES[0]);
    setSelectedSort(SORT_OPTIONS[0]);
    setFilterVisible(false);
  }, [PRICE_RANGES]);

  const header = (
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
                }}
                placeholder="What are you looking for?"
                placeholderTextColor={theme.colors.mutedForeground}
                value={inputText}
                onChangeText={(v) => {
                  setInputText(v);
                  const next = v.length > 0;
                  if (next !== hasDraft) setHasDraft(next);
                }}
                onSubmitEditing={commitSearch}
                returnKeyType="search"
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
              />
              {hasDraft && (
                <TouchableOpacity onPress={clearInput} hitSlop={8}>
                  <MaterialIcons name="cancel" size={18} color={theme.colors.mutedForeground} />
                </TouchableOpacity>
              )}
            </Box>
          </Box>

          <TouchableOpacity onPress={() => setFilterVisible(true)}>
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
              {(selectedPriceRange.min > 0 || selectedSort.value !== "relevance") && (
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
  );

  const renderItem = useCallback(
    ({ item }: { item: Product }) => (
      <Box padding="s" flex={1}>
        <ProductCard
          id={item.ID.toString()}
          image={item.Image}
          title={item.Title}
          price={item.Price}
          currency={item.Currency}
          onPress={() =>
            router.push({ pathname: `/product/[id]`, params: { id: item.ID.toString() } })
          }
        />
      </Box>
    ),
    [],
  );

  const initialEmptyState = (
    <Box flex={1} alignItems="center" justifyContent="center" paddingHorizontal="xl">
      <WindowShoppingSvg width={220} height={160} style={{ marginBottom: 32 }} />
      <Text variant="header" textAlign="center" marginBottom="s">
        Search
      </Text>
      <Text variant="body" color="mutedForeground" textAlign="center" lineHeight={22}>
        Find your favorite items by title or brand
      </Text>
    </Box>
  );

  const emptyState = (
    <Box flex={1} alignItems="center" justifyContent="center" paddingHorizontal="xl">
      <Box alignItems="center" marginBottom="xl">
        <VoidSvg width={200} height={150} style={{ marginBottom: 24 }} />
      </Box>
      <Text variant="header" textAlign="center" marginBottom="s">
        No matches found
      </Text>
      <Text
        variant="body"
        color="mutedForeground"
        textAlign="center"
        lineHeight={22}
        marginBottom="l"
      >
        Try changing your keywords or removing some filters to see more results.
      </Text>
    </Box>
  );

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right"]}
    >
      <Box flex={1} backgroundColor="background">
        <DesktopContainer>
          {header}
          <FlashList
            data={products}
            renderItem={renderItem}
            numColumns={cols}
            key={cols}
            ListEmptyComponent={
              isLoading ? <Skeleton /> : !activeQuery ? initialEmptyState : emptyState
            }
            contentContainerStyle={{ flexGrow: 1, paddingBottom: 20 }}
            refreshControl={
              activeQuery.trim() ? (
                <RefreshControl
                  refreshing={isRefetching}
                  onRefresh={refetch}
                  tintColor={theme.colors.primary}
                />
              ) : undefined
            }
          />
        </DesktopContainer>

        <Paywall
          isVisible={showPaywall}
          onClose={() => setShowPaywall(false)}
          title="Search Limit Reached"
          description="You've used all your daily image searches. Upgrade to Tokio Pro for unlimited visual searches, or wait until tomorrow."
        />

        <Modal
          animationType="slide"
          transparent
          visible={filterVisible}
          onRequestClose={() => setFilterVisible(false)}
        >
          <Box
            flex={1}
            backgroundColor="background"
            opacity={0.3}
            position="absolute"
            top={0}
            left={0}
            right={0}
            bottom={0}
          />
          <Box flex={1} justifyContent="flex-end">
            <Box
              backgroundColor="background"
              borderTopLeftRadius="l"
              borderTopRightRadius="l"
              height="70%"
              padding="l"
            >
              <Box
                flexDirection="row"
                justifyContent="space-between"
                alignItems="center"
                marginBottom="l"
              >
                <Text variant="subheader">Refine Results</Text>
                <TouchableOpacity onPress={() => setFilterVisible(false)}>
                  <MaterialIcons name="close" size={24} color={theme.colors.foreground} />
                </TouchableOpacity>
              </Box>

              <ScrollView showsVerticalScrollIndicator={false}>
                <Text variant="bodySemiBold" marginBottom="m" fontSize={13} color="mutedForeground">
                  Sort By
                </Text>
                <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
                  {SORT_OPTIONS.map((opt) => (
                    <FilterChip
                      key={opt.value}
                      label={opt.label}
                      selected={selectedSort.value === opt.value}
                      onPress={() => setSelectedSort(opt)}
                    />
                  ))}
                </Box>

                <Text variant="bodySemiBold" marginBottom="m" fontSize={13} color="mutedForeground">
                  Price Range
                </Text>
                <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
                  {PRICE_RANGES.map((r) => (
                    <FilterChip
                      key={r.label}
                      label={r.label}
                      selected={selectedPriceRange.label === r.label}
                      onPress={() => setSelectedPriceRange(r)}
                    />
                  ))}
                </Box>
              </ScrollView>

              <Box flexDirection="row" gap="m" paddingVertical="m">
                <TouchableOpacity onPress={handleClearFilters} style={{ flex: 1 }}>
                  <Box
                    alignItems="center"
                    padding="m"
                    borderRadius="m"
                    borderWidth={1}
                    borderColor="muted"
                    backgroundColor="transparent"
                  >
                    <Text variant="bodySemiBold" color="mutedForeground">
                      Reset
                    </Text>
                  </Box>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setFilterVisible(false)} style={{ flex: 1 }}>
                  <Box alignItems="center" padding="m" borderRadius="m" backgroundColor="primary">
                    <Text variant="bodyBold" color="primaryForeground">
                      Apply
                    </Text>
                  </Box>
                </TouchableOpacity>
              </Box>
            </Box>
          </Box>
        </Modal>
      </Box>
    </SafeAreaView>
  );
}

const SkeletonItem = () => (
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
);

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
        renderItem={() => <SkeletonItem />}
      />
    </Box>
  );
}
