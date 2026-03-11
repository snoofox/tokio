import React, { useState, useCallback, useRef } from "react";
import {
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
  Pressable,
  Modal,
  RefreshControl,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";

import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Theme } from "@/theme";
import http from "@/utils/http";
import VoidSvg from "@/assets/svg/undraw_void_wez2.svg";
import BrowsingSvg from "@/assets/svg/undraw_browsing_z5g5.svg";
import SearchSkeleton from "@/components/skeletons/search-skeleton";
import { ErrorHandler } from "@/components/errors";
import { ShadowBox } from "@/components/ui/shadow-box";
import { IMAGE_CDN } from "@/utils/cfg";
import { DesktopContainer } from "@/components/desktop-container";

const CATEGORIES = [
  "All",
  "Tops",
  "Bottoms",
  "Dresses",
  "Outerwear",
  "Footwear",
  "Bags",
  "Jewellery",
  "Ethnicwear",
  "Activewear",
  "Innerwear",
  "Headwear",
];

const PRICE_RANGES = [
  { label: "Any Price", min: 0, max: 0 },
  { label: "Under ₹1,000", min: 0, max: 1000 },
  { label: "₹1,000 - ₹3,000", min: 1000, max: 3000 },
  { label: "₹3,000 - ₹10,000", min: 3000, max: 10000 },
  { label: "Luxury (₹10,000+)", min: 10000, max: 0 },
];

const SORT_OPTIONS = [
  { label: "Recommended", value: "relevance" },
  { label: "Price: Low to High", value: "price_asc" },
  { label: "Price: High to Low", value: "price_desc" },
  { label: "Newest Arrivals", value: "newest" },
];

interface Product {
  ID: number;
  Title: string;
  Brand: string;
  Price: string;
  Category: string;
  Image: string;
}

function getCols(w: number): number {
  if (w >= 1024) return 4;
  if (w >= 768) return 3;
  return 2;
}

const FilterChip = ({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) => {
  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
    >
      <ShadowBox
        padding="none"
        offset={selected ? 3 : 0}
        backgroundColor={selected ? "foreground" : "card"}
        borderColor={selected ? "foreground" : "border"}
        borderRadius="s"
        borderWidth={3}
      >
        <Box paddingHorizontal="m" paddingVertical="s">
          <Text variant="caption" fontWeight="700" color={selected ? "background" : "foreground"}>
            {label}
          </Text>
        </Box>
      </ShadowBox>
    </Pressable>
  );
};

export default function Search() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cols = getCols(width);
  const searchInputRef = useRef<TextInput>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedPriceRange, setSelectedPriceRange] = useState(PRICE_RANGES[0]);
  const [selectedSort, setSelectedSort] = useState(SORT_OPTIONS[0]);
  const [isFilterModalVisible, setFilterModalVisible] = useState(false);

  const hasSearched = !!(
    activeQuery ||
    selectedCategory !== "All" ||
    selectedPriceRange.min > 0 ||
    selectedSort.value !== "relevance"
  );

  const {
    data: productsData,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ["/search", activeQuery, selectedCategory, selectedPriceRange, selectedSort.value],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        q: activeQuery,
        sort: selectedSort.value,
      };

      if (selectedCategory !== "All") {
        params.category = selectedCategory;
      }
      if (selectedPriceRange.min > 0) {
        params.min_price = selectedPriceRange.min;
      }
      if (selectedPriceRange.max > 0) {
        params.max_price = selectedPriceRange.max;
      }

      const { data } = await http.get("/search", { params });
      return data.products as Product[];
    },
    enabled: hasSearched,
  });

  const products = productsData || [];
  const isEmpty = products.length === 0;

  const handleSearch = useCallback(() => {
    setActiveQuery(searchQuery.trim());
  }, [searchQuery]);

  const handleClearFilters = useCallback(() => {
    setSelectedPriceRange(PRICE_RANGES[0]);
    setSelectedSort(SORT_OPTIONS[0]);
    setFilterModalVisible(false);
  }, []);

  const handleCategoryChange = useCallback((category: string) => {
    setSelectedCategory(category);
  }, []);

  const renderFilterModal = () => (
    <Modal
      animationType="slide"
      transparent={true}
      visible={isFilterModalVisible}
      onRequestClose={() => setFilterModalVisible(false)}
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
          borderWidth={3}
          borderColor="border"
          borderBottomWidth={0}
        >
          <Box
            flexDirection="row"
            justifyContent="space-between"
            alignItems="center"
            marginBottom="l"
          >
            <Text variant="subheader">Refine Results</Text>
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setFilterModalVisible(false);
              }}
            >
              <MaterialIcons name="close" size={24} color={theme.colors.foreground} />
            </TouchableOpacity>
          </Box>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text variant="body" fontWeight="700" marginBottom="m">
              Sort By
            </Text>
            <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
              {SORT_OPTIONS.map((option) => (
                <FilterChip
                  key={option.value}
                  label={option.label}
                  selected={selectedSort.value === option.value}
                  onPress={() => setSelectedSort(option)}
                />
              ))}
            </Box>

            <Text variant="body" fontWeight="700" marginBottom="m">
              Price Range
            </Text>
            <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
              {PRICE_RANGES.map((range) => (
                <FilterChip
                  key={range.label}
                  label={range.label}
                  selected={selectedPriceRange.label === range.label}
                  onPress={() => setSelectedPriceRange(range)}
                />
              ))}
            </Box>
          </ScrollView>

          <Box flexDirection="row" gap="m" paddingVertical="m">
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                handleClearFilters();
              }}
              style={{ flex: 1 }}
            >
              <Box
                alignItems="center"
                padding="m"
                borderRadius="s"
                borderWidth={3}
                borderColor="border"
                backgroundColor="card"
              >
                <Text fontWeight="700">Reset</Text>
              </Box>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setFilterModalVisible(false);
              }}
              style={{ flex: 1 }}
            >
              <ShadowBox
                padding="none"
                offset={3}
                backgroundColor="foreground"
                borderColor="border"
              >
                <Box alignItems="center" padding="m">
                  <Text color="background" fontWeight="800">
                    Apply
                  </Text>
                </Box>
              </ShadowBox>
            </TouchableOpacity>
          </Box>
        </Box>
      </Box>
    </Modal>
  );

  const renderHeader = () => (
    <Box paddingBottom="s" backgroundColor="background">
      <Box paddingHorizontal="m" style={{ paddingTop: insets.top + 20 }}>
        <Box flexDirection="row" gap="s" alignItems="center" marginBottom="m">
          <Box flex={1} position="relative" marginRight="s" marginBottom="s">
            <Box
              position="absolute"
              top={3}
              left={3}
              right={-3}
              bottom={-3}
              backgroundColor="shadow"
              borderRadius="s"
            />
            <Box
              flexDirection="row"
              alignItems="center"
              backgroundColor="card"
              borderWidth={3}
              borderColor="border"
              borderRadius="s"
              height={48}
              paddingHorizontal="m"
            >
              <MaterialIcons name="search" size={20} color={theme.colors.mutedForeground} />
              <TextInput
                ref={searchInputRef}
                style={{
                  flex: 1,
                  marginLeft: 10,
                  fontSize: 16,
                  color: theme.colors.foreground,
                  height: "100%",
                  fontFamily: "Poppins_500Medium",
                }}
                placeholder="What are you looking for?"
                placeholderTextColor={theme.colors.mutedForeground}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={handleSearch}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSearchQuery("");
                  }}
                >
                  <MaterialIcons name="cancel" size={18} color={theme.colors.mutedForeground} />
                </TouchableOpacity>
              )}
            </Box>
          </Box>

          {/* Filter Button */}
          <TouchableOpacity
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setFilterModalVisible(true);
            }}
          >
            <ShadowBox padding="none" offset={3}>
              <Box
                width={48}
                height={48}
                borderRadius="s"
                backgroundColor="card"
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
            </ShadowBox>
          </TouchableOpacity>
        </Box>

        {/* Horizontal Categories */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingRight: 20 }}
        >
          {CATEGORIES.map((category) => {
            const isSelected = selectedCategory === category;
            return (
              <Pressable
                key={category}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  handleCategoryChange(category);
                }}
              >
                <Box marginRight="s" marginBottom="s">
                  <ShadowBox
                    padding="none"
                    offset={isSelected ? 3 : 0}
                    backgroundColor={isSelected ? "foreground" : "card"}
                    borderColor="border"
                    borderRadius="s"
                  >
                    <Box paddingHorizontal="l" paddingVertical="s">
                      <Text
                        fontWeight={isSelected ? "800" : "600"}
                        color={isSelected ? "background" : "mutedForeground"}
                      >
                        {category}
                      </Text>
                    </Box>
                  </ShadowBox>
                </Box>
              </Pressable>
            );
          })}
        </ScrollView>
      </Box>
    </Box>
  );

  const getCurrencySymbol = (currency?: string) => {
    switch (currency) {
      case "INR":
        return "₹";
      case "USD":
        return "$";
      case "EUR":
        return "€";
      default:
        return "₹";
    }
  };

  const renderProductItem = ({ item }: { item: Product }) => {
    return (
      <Box padding="s" flex={1}>
        <TouchableOpacity
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push({
              pathname: `/product/[id]`,
              params: {
                id: item.ID.toString(),
              },
            });
          }}
          activeOpacity={0.8}
        >
          <Card variant="flat" padding="none" overflow="hidden" backgroundColor="card">
            <Box
              width="100%"
              backgroundColor="muted"
              position="relative"
              style={{ aspectRatio: 0.75 }}
            >
              {item.Image && (
                <Image
                  source={item.Image.startsWith("http") ? item.Image : `${IMAGE_CDN}${item.Image}`}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                  transition={200}
                  recyclingKey={item.ID.toString()}
                />
              )}

              <Box
                position="absolute"
                bottom={8}
                right={8}
                backgroundColor="background"
                paddingHorizontal="s"
                paddingVertical="xs"
                borderRadius="s"
              >
                <Text variant="caption" fontWeight="800">
                  {getCurrencySymbol()} {item.Price}
                </Text>
              </Box>
            </Box>

            <Box padding="m">
              <Text variant="body" fontWeight="700" marginBottom="xs" numberOfLines={2}>
                {item.Title}
              </Text>

              <Text
                variant="caption"
                color="mutedForeground"
                textTransform="capitalize"
                fontWeight="600"
              >
                {item.Category}
              </Text>
            </Box>
          </Card>
        </TouchableOpacity>
      </Box>
    );
  };

  const renderEmptyState = () => (
    <Box
      flex={1}
      alignItems="center"
      justifyContent="center"
      paddingHorizontal="xl"
      paddingTop="xl"
    >
      <Box alignItems="center" marginBottom="xl">
        {hasSearched ? (
          <VoidSvg width={200} height={150} style={{ marginBottom: 24 }} />
        ) : (
          <BrowsingSvg width={200} height={150} style={{ marginBottom: 24 }} />
        )}
      </Box>

      <Text variant="header" textAlign="center" marginBottom="s">
        {hasSearched ? "No matches found" : "Discover Your Style"}
      </Text>

      <Text
        variant="body"
        color="mutedForeground"
        textAlign="center"
        lineHeight={22}
        marginBottom="l"
      >
        {hasSearched
          ? "Try changing your keywords or removing some filters to see more results."
          : "Search for brands, products, and styles to find exactly what you're looking for."}
      </Text>

      {!hasSearched && (
        <Box flexDirection="row" flexWrap="wrap" justifyContent="center" gap="s" marginTop="m">
          {["Summer Dress", "Leather Jacket", "Sneakers"].map((tag) => (
            <TouchableOpacity
              key={tag}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setSearchQuery(tag);
                setActiveQuery(tag);
              }}
            >
              <ShadowBox padding="none" offset={3} backgroundColor="card">
                <Box paddingHorizontal="m" paddingVertical="s">
                  <Text color="primary" fontWeight="700">
                    {tag}
                  </Text>
                </Box>
              </ShadowBox>
            </TouchableOpacity>
          ))}
        </Box>
      )}
    </Box>
  );

  return (
    <Box flex={1} backgroundColor="background">
      <SafeAreaView
        style={{ flex: 1, backgroundColor: theme.colors.background }}
        edges={["left", "right", "bottom"]}
      >
        <DesktopContainer>
          {renderHeader()}

          {!hasSearched ? (
            <ScrollView contentContainerStyle={{ flexGrow: 1 }}>{renderEmptyState()}</ScrollView>
          ) : error && isEmpty ? (
            <ErrorHandler error={error} onRetry={() => refetch()} />
          ) : (
            <Box flex={1}>
              {isLoading && isEmpty ? (
                <SearchSkeleton />
              ) : isEmpty ? (
                renderEmptyState()
              ) : (
                <FlashList
                  data={products}
                  numColumns={cols}
                  key={cols}
                  masonry={true}
                  keyboardDismissMode="on-drag"
                  overScrollMode="never"
                  contentContainerStyle={{
                    paddingHorizontal: theme.spacing.s,
                    paddingTop: 16,
                    paddingBottom: 100,
                  }}
                  keyExtractor={(item) => item.ID.toString()}
                  refreshControl={
                    <RefreshControl
                      refreshing={isRefetching}
                      onRefresh={() => refetch()}
                      tintColor={theme.colors.primary}
                      colors={[theme.colors.primary]}
                    />
                  }
                  ListFooterComponent={() =>
                    isRefetching && products.length > 0 ? (
                      <Box padding="l" alignItems="center">
                        <ActivityIndicator size="small" color={theme.colors.primary} />
                      </Box>
                    ) : (
                      <Box height={40} />
                    )
                  }
                  renderItem={renderProductItem}
                />
              )}
            </Box>
          )}

          {renderFilterModal()}
        </DesktopContainer>
      </SafeAreaView>
    </Box>
  );
}
