import React, { useState, useCallback, useRef, useMemo } from "react";
import {
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
  Platform,
  Pressable,
  Modal,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";

const CATEGORIES = ["All", "Dresses", "Tops", "Bottoms", "Outerwear", "Shoes", "Accessories", "Bags"];

const PRICE_RANGES = [
  { label: "Any Price", min: 0, max: 0 },
  { label: "Under $50", min: 0, max: 50 },
  { label: "$50 - $100", min: 50, max: 100 },
  { label: "$100 - $200", min: 100, max: 200 },
  { label: "Luxury ($200+)", min: 200, max: 0 },
];

const SORT_OPTIONS = [
  { label: "Recommended", value: "relevance" },
  { label: "Price: Low to High", value: "price_asc" },
  { label: "Price: High to Low", value: "price_desc" },
  { label: "Newest Arrivals", value: "newest" },
];

const MOCK_PRODUCTS = [
  { ID: 1, Title: "Floral Summer Dress", Brand: "Zara", Price: "$89", Category: "dresses", Image: "/placeholder1.jpg" },
  { ID: 2, Title: "Leather Jacket", Brand: "H&M", Price: "$159", Category: "outerwear", Image: "/placeholder2.jpg" },
  { ID: 3, Title: "White Sneakers", Brand: "Nike", Price: "$120", Category: "shoes", Image: "/placeholder3.jpg" },
  { ID: 4, Title: "Silk Blouse", Brand: "Mango", Price: "$75", Category: "tops", Image: "/placeholder4.jpg" },
  { ID: 5, Title: "High-Waist Jeans", Brand: "Levi's", Price: "$95", Category: "bottoms", Image: "/placeholder5.jpg" },
  { ID: 6, Title: "Crossbody Bag", Brand: "Coach", Price: "$280", Category: "bags", Image: "/placeholder6.jpg" },
  { ID: 7, Title: "Gold Necklace", Brand: "Pandora", Price: "$145", Category: "accessories", Image: "/placeholder7.jpg" },
  { ID: 8, Title: "Midi Skirt", Brand: "Uniqlo", Price: "$45", Category: "bottoms", Image: "/placeholder8.jpg" },
];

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
  const theme = useTheme<Theme>();
  return (
    <Pressable onPress={onPress}>
      <Box
        backgroundColor={selected ? "foreground" : "card"}
        borderWidth={2}
        borderColor={selected ? "foreground" : "border"}
        borderRadius="s"
        paddingHorizontal="m"
        paddingVertical="s"
        marginRight="s"
        style={selected ? {
          shadowColor: "#000",
          shadowOffset: { width: 2, height: 2 },
          shadowOpacity: 1,
          shadowRadius: 0,
          elevation: 2,
        } : undefined}
      >
        <Text
          variant="caption"
          fontWeight="700"
          color={selected ? "background" : "foreground"}
        >
          {label}
        </Text>
      </Box>
    </Pressable>
  );
};

export default function Search() {
  const theme = useTheme<Theme>();
  const { width } = useWindowDimensions();
  const cols = getCols(width);
  const searchInputRef = useRef<TextInput>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedPriceRange, setSelectedPriceRange] = useState(PRICE_RANGES[0]);
  const [selectedSort, setSelectedSort] = useState(SORT_OPTIONS[0]);
  const [isFilterModalVisible, setFilterModalVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const filteredProducts = useMemo(() => {
    let filtered = [...MOCK_PRODUCTS];

    if (activeQuery) {
      filtered = filtered.filter(
        (product) =>
          product.Title.toLowerCase().includes(activeQuery.toLowerCase()) ||
          product.Brand.toLowerCase().includes(activeQuery.toLowerCase())
      );
    }

    if (selectedCategory !== "All") {
      filtered = filtered.filter(
        (product) => product.Category === selectedCategory.toLowerCase()
      );
    }

    if (selectedPriceRange.min > 0 || selectedPriceRange.max > 0) {
      filtered = filtered.filter((product) => {
        const price = parseInt(product.Price.replace("$", ""));
        if (selectedPriceRange.min > 0 && price < selectedPriceRange.min) return false;
        if (selectedPriceRange.max > 0 && price > selectedPriceRange.max) return false;
        return true;
      });
    }

    if (selectedSort.value === "price_asc") {
      filtered.sort((a, b) => {
        const priceA = parseInt(a.Price.replace("$", ""));
        const priceB = parseInt(b.Price.replace("$", ""));
        return priceA - priceB;
      });
    } else if (selectedSort.value === "price_desc") {
      filtered.sort((a, b) => {
        const priceA = parseInt(a.Price.replace("$", ""));
        const priceB = parseInt(b.Price.replace("$", ""));
        return priceB - priceA;
      });
    }

    return filtered;
  }, [activeQuery, selectedCategory, selectedPriceRange, selectedSort]);

  const hasSearched =
    activeQuery ||
    selectedCategory !== "All" ||
    selectedPriceRange.min > 0 ||
    selectedSort.value !== "relevance";

  const isEmpty = filteredProducts.length === 0;


  const handleSearch = useCallback(() => {
    setIsLoading(true);
    setTimeout(() => {
      setActiveQuery(searchQuery.trim());
      setIsLoading(false);
    }, 500);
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
      <Box flex={1} backgroundColor="background" opacity={0.3} position="absolute" top={0} left={0} right={0} bottom={0} />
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
          style={{
            shadowColor: "#000",
            shadowOffset: { width: 0, height: -4 },
            shadowOpacity: 1,
            shadowRadius: 0,
            elevation: 10,
          }}
        >
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="l">
            <Text variant="subheader">Refine Results</Text>
            <TouchableOpacity onPress={() => setFilterModalVisible(false)}>
              <Ionicons name="close" size={24} color={theme.colors.foreground} />
            </TouchableOpacity>
          </Box>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text variant="body" fontWeight="700" marginBottom="m">Sort By</Text>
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

            <Text variant="body" fontWeight="700" marginBottom="m">Price Range</Text>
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
            <TouchableOpacity onPress={handleClearFilters} style={{ flex: 1 }}>
              <Box
                alignItems="center"
                padding="m"
                borderRadius="s"
                borderWidth={2}
                borderColor="border"
                backgroundColor="card"
              >
                <Text fontWeight="700">Reset</Text>
              </Box>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setFilterModalVisible(false);
              }}
              style={{ flex: 1 }}
            >
              <Box
                alignItems="center"
                backgroundColor="foreground"
                padding="m"
                borderRadius="s"
                borderWidth={2}
                borderColor="border"
                style={{
                  shadowColor: "#000",
                  shadowOffset: { width: 3, height: 3 },
                  shadowOpacity: 1,
                  shadowRadius: 0,
                  elevation: 3,
                }}
              >
                <Text color="background" fontWeight="800">Apply</Text>
              </Box>
            </TouchableOpacity>
          </Box>
        </Box>
      </Box>
    </Modal>
  );

  const renderHeader = () => (
    <Box paddingBottom="s" backgroundColor="background">
      {/* Search Input Area */}
      <Box paddingHorizontal="m" paddingTop={Platform.OS === 'android' ? 'xl' : 's'}>
        <Box flexDirection="row" gap="s" alignItems="center" marginBottom="m">
          <Box
            flex={1}
            flexDirection="row"
            alignItems="center"
            backgroundColor="card"
            borderWidth={2}
            borderColor="border"
            borderRadius="s"
            height={48}
            paddingHorizontal="m"
          >
            <Ionicons name="search-outline" size={20} color={theme.colors.mutedForeground} />
            <TextInput
              ref={searchInputRef}
              style={{
                flex: 1,
                marginLeft: 10,
                fontSize: 16,
                color: theme.colors.foreground,
                height: "100%",
              }}
              placeholder="What are you looking for?"
              placeholderTextColor={theme.colors.mutedForeground}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearch}
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery("")}>
                <Ionicons name="close-circle" size={18} color={theme.colors.mutedForeground} />
              </TouchableOpacity>
            )}
          </Box>

          {/* Filter Button */}
          <TouchableOpacity onPress={() => setFilterModalVisible(true)}>
            <Box
              width={48}
              height={48}
              borderRadius="s"
              backgroundColor="card"
              borderWidth={2}
              borderColor="border"
              alignItems="center"
              justifyContent="center"
            >
              <Ionicons name="options-outline" size={22} color={theme.colors.foreground} />
              {(selectedPriceRange.min > 0 || selectedSort.value !== 'relevance') && (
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

        {/* Horizontal Categories */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 20 }}>
          {CATEGORIES.map((category) => {
            const isSelected = selectedCategory === category;
            return (
              <Pressable key={category} onPress={() => handleCategoryChange(category)}>
                <Box
                  marginRight="s"
                  paddingHorizontal="l"
                  paddingVertical="s"
                  borderRadius="s"
                  backgroundColor={isSelected ? "foreground" : "transparent"}
                  borderWidth={2}
                  borderColor={isSelected ? "foreground" : "border"}
                  style={isSelected ? {
                    shadowColor: "#000",
                    shadowOffset: { width: 2, height: 2 },
                    shadowOpacity: 1,
                    shadowRadius: 0,
                    elevation: 2,
                  } : undefined}
                >
                  <Text
                    fontWeight={isSelected ? "800" : "600"}
                    color={isSelected ? "background" : "mutedForeground"}
                  >
                    {category}
                  </Text>
                </Box>
              </Pressable>
            );
          })}
        </ScrollView>
      </Box>
    </Box>
  );

  const renderProductItem = ({ item }: { item: typeof MOCK_PRODUCTS[0] }) => {
    return (
      <Pressable
        onPress={() =>
          router.push({
            pathname: `/product/[id]`,
            params: { id: item.ID.toString() },
          })
        }
        style={{
          flex: 1,
          margin: 6,
          marginBottom: 20,
        }}
      >
        <Box position="relative" marginBottom="s">
          <Box
            width="100%"
            style={{ aspectRatio: 0.75 }}
            backgroundColor="muted"
            borderRadius="m"
            alignItems="center"
            justifyContent="center"
          >
            <Ionicons name="image-outline" size={40} color={theme.colors.mutedForeground} />
          </Box>
          {/* Subtle Price Tag */}
          <Box
            position="absolute"
            bottom={8}
            left={8}
            backgroundColor="background"
            paddingHorizontal="s"
            paddingVertical="xs"
            borderRadius="m"
            shadowColor="background"
            shadowOpacity={0.1}
            shadowRadius={4}
            elevation={2}
          >
            <Text variant="caption" fontWeight="bold">
              {item.Price}
            </Text>
          </Box>
        </Box>

        <Box paddingHorizontal="xs">
          <Text variant="body" fontWeight="600" numberOfLines={1}>
            {item.Brand || "Brand Name"}
          </Text>
          <Text variant="caption" color="mutedForeground" numberOfLines={1} marginTop="xs">
            {item.Title}
          </Text>
        </Box>
      </Pressable>
    );
  };

  const renderEmptyState = () => (
    <Box flex={1} alignItems="center" justifyContent="center" paddingHorizontal="xl" paddingTop="xl">
      <Box
        width={100}
        height={100}
        borderRadius="l"
        backgroundColor="card"
        alignItems="center"
        justifyContent="center"
        marginBottom="l"
      >
        <Ionicons
          name={hasSearched ? "search-outline" : "sparkles-outline"}
          size={40}
          color={theme.colors.primary}
        />
      </Box>

      <Text variant="header" textAlign="center" marginBottom="s">
        {hasSearched ? "No matches found" : "Discover Your Style"}
      </Text>

      <Text variant="body" color="mutedForeground" textAlign="center" lineHeight={22} marginBottom="l">
        {hasSearched
          ? "Try changing your keywords or removing some filters to see more results."
          : "Explore our AI-curated collection of the latest fashion trends tailored just for you."
        }
      </Text>

      {!hasSearched && (
        <Box flexDirection="row" flexWrap="wrap" justifyContent="center" gap="s" marginTop="m">
          {["Summer Dress", "Leather Jacket", "Sneakers"].map(tag => (
            <TouchableOpacity key={tag} onPress={() => { setSearchQuery(tag); setActiveQuery(tag); }}>
              <Box paddingHorizontal="m" paddingVertical="s" backgroundColor="card" borderRadius="m" borderWidth={1} borderColor="border">
                <Text color="primary">{tag}</Text>
              </Box>
            </TouchableOpacity>
          ))}
        </Box>
      )}
    </Box>
  );

  return (
    <Box flex={1} backgroundColor="background">
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={{ flex: 1 }}>
        {renderHeader()}

        {(!hasSearched && !activeQuery && selectedCategory === 'All') ? (
          <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
            {renderEmptyState()}
          </ScrollView>
        ) : (
          <Box flex={1}>
            {isEmpty && !isLoading ? (
              renderEmptyState()
            ) : (
              <FlashList
                data={filteredProducts}
                numColumns={cols}
                contentContainerStyle={{
                  paddingHorizontal: 8,
                  paddingTop: 16,
                  paddingBottom: 100,
                }}
                keyExtractor={(item) => item.ID.toString()}
                ListFooterComponent={() =>
                  isLoading ? (
                    <Box padding="l" alignItems="center">
                      <ActivityIndicator size="small" color={theme.colors.primary} />
                    </Box>
                  ) : <Box height={40} />
                }
                renderItem={renderProductItem}
              />
            )}
          </Box>
        )}

        {renderFilterModal()}
      </SafeAreaView>
    </Box>
  );
}
