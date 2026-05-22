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
import { router } from "expo-router";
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

type SortOption = (typeof SORT_OPTIONS)[number];

const getPriceRanges = (symbol: string) =>
  [
    { label: "Any Price", min: 0, max: 0 },
    { label: `Under ${symbol}1,000`, min: 0, max: 1000 },
    { label: `${symbol}1,000 - ${symbol}3,000`, min: 1000, max: 3000 },
    { label: `${symbol}3,000 - ${symbol}10,000`, min: 3000, max: 10000 },
    { label: `Luxury (${symbol}10,000+)`, min: 10000, max: 0 },
  ] as const;

type PriceRange = ReturnType<typeof getPriceRanges>[number];

export default function Search() {
  const { user } = useAuth();
  const { cols } = useLayout();
  const theme = useTheme<Theme>();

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
  const filterSheetRef = useRef<BottomSheetModal>(null);

  const [focused, setFocused] = useState(false);

  const queryParts = [
    `sort=${encodeURIComponent(selectedSort.value)}`,
    `q=${encodeURIComponent(activeQuery.trim())}`,
  ];
  if (selectedPriceRange.min > 0) queryParts.push(`min_price=${selectedPriceRange.min}`);
  if (selectedPriceRange.max > 0) queryParts.push(`max_price=${selectedPriceRange.max}`);
  if (user?.Gender) queryParts.push(`gender=${encodeURIComponent(user.Gender)}`);

  const query = useQuery<{ products: SearchProduct[] }, AnyError>({
    queryKey: [`/search?${queryParts.join("&")}`],
    enabled: !!activeQuery.trim(),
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
                      }}
                      placeholder="What are you looking for?"
                      placeholderTextColor={theme.colors.mutedForeground}
                      value={inputText}
                      onChangeText={(v) => {
                        setInputText(v);
                        const next = v.length > 0;
                        if (next !== hasDraft) setHasDraft(next);
                      }}
                      onSubmitEditing={() => setActiveQuery(inputText.trim())}
                      returnKeyType="search"
                      onFocus={() => setFocused(true)}
                      onBlur={() => setFocused(false)}
                    />
                    {hasDraft && (
                      <TouchableOpacity
                        onPress={() => {
                          setInputText("");
                          setHasDraft(false);
                          setActiveQuery("");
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

                <TouchableOpacity onPress={() => filterSheetRef.current?.present()}>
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
          {activeQuery.trim() ? (
            <Await state={query} fallback={<Skeleton />} inline>
              <FlashList
                data={query.data?.products ?? []}
                renderItem={({ item }: { item: SearchProduct }) => (
                  <Box padding="s" flex={1}>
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
                numColumns={cols}
                key={cols}
                ListEmptyComponent={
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
                    Search
                  </Text>
                  <Text variant="body" color="mutedForeground" textAlign="center" lineHeight={22}>
                    Find your favorite items by title or brand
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
                    setSelectedPriceRange(PRICE_RANGES[0]);
                    setSelectedSort(SORT_OPTIONS[0]);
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
                      Reset
                    </Text>
                  </Box>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => filterSheetRef.current?.dismiss()}
                  style={{ flex: 1 }}
                >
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
              Sort By
            </Text>
            <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
              {SORT_OPTIONS.map((opt) => (
                <Pressable key={opt.value} onPress={() => setSelectedSort(opt)}>
                  <Box
                    paddingHorizontal="m"
                    paddingVertical="s"
                    borderRadius="full"
                    backgroundColor={selectedSort.value === opt.value ? "primary" : "transparent"}
                    borderWidth={1}
                    borderColor={selectedSort.value === opt.value ? "primary" : "muted"}
                  >
                    <Text
                      variant="captionSemiBold"
                      fontSize={13}
                      color={
                        selectedSort.value === opt.value ? "primaryForeground" : "mutedForeground"
                      }
                    >
                      {opt.label}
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
                <Pressable key={r.label} onPress={() => setSelectedPriceRange(r)}>
                  <Box
                    paddingHorizontal="m"
                    paddingVertical="s"
                    borderRadius="full"
                    backgroundColor={
                      selectedPriceRange.label === r.label ? "primary" : "transparent"
                    }
                    borderWidth={1}
                    borderColor={selectedPriceRange.label === r.label ? "primary" : "muted"}
                  >
                    <Text
                      variant="captionSemiBold"
                      fontSize={13}
                      color={
                        selectedPriceRange.label === r.label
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
