import React, { useState, useCallback, useRef } from "react";
import {
  TextInput,
  TouchableOpacity,
  ScrollView,
  useWindowDimensions,
  Pressable,
  Modal,
  RefreshControl,
  Alert,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import EventSource from "react-native-sse";
import { useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Theme } from "@/theme";
import http, { getAuthHeaders } from "@/utils/http";
import VoidSvg from "@/assets/svg/undraw_void_wez2.svg";
import BrowsingSvg from "@/assets/svg/undraw_browsing_z5g5.svg";
import SearchSkeleton from "@/components/skeletons/search-skeleton";
import { IMAGE_CDN, BASE_URL } from "@/utils/cfg";
import { DesktopContainer } from "@/components/desktop-container";
import { useAuth } from "@/ctx/auth";
import { Paywall } from "@/components/ui/paywall";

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

const SORT_OPTIONS = [
  { label: "Recommended", value: "relevance" },
  { label: "Price: Low to High", value: "price_asc" },
  { label: "Price: High to Low", value: "price_desc" },
  { label: "Newest Arrivals", value: "newest" },
];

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

const getPriceRanges = (symbol: string) => [
  { label: "Any Price", min: 0, max: 0 },
  { label: `Under ${symbol}1,000`, min: 0, max: 1000 },
  { label: `${symbol}1,000 - ${symbol}3,000`, min: 1000, max: 3000 },
  { label: `${symbol}3,000 - ${symbol}10,000`, min: 3000, max: 10000 },
  { label: `Luxury (${symbol}10,000+)`, min: 10000, max: 0 },
];

const formatPrice = (currency: string, price: string | number) => {
  const symbol = getCurrencySymbol(currency);
  const n = typeof price === "string" ? parseFloat(price) : price;
  return `${symbol} ${n.toLocaleString()}`;
};

interface Product {
  ID: number;
  Title: string;
  Brand: string;
  Price: string;
  Currency: string;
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
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cols = getCols(width);

  const inputRef = useRef<TextInput>(null);

  const draft = useRef("");
  const [hasDraft, setHasDraft] = useState(false);

  const currencySymbol = getCurrencySymbol(user?.Region || "INR");
  const PRICE_RANGES = getPriceRanges(currencySymbol);

  const [activeQuery, setActiveQuery] = useState("");
  const [imageURL, setImageURL] = useState("");
  const searchToken = useRef("");
  const [streamStatus, setStreamStatus] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedPriceRange, setSelectedPriceRange] = useState(PRICE_RANGES[0]);
  const [selectedSort, setSelectedSort] = useState(SORT_OPTIONS[0]);
  const [filterVisible, setFilterVisible] = useState(false);

  const [showPaywall, setShowPaywall] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);

  const hasSearched = !!(
    activeQuery ||
    imageURL ||
    selectedCategory !== "All" ||
    selectedPriceRange.min > 0 ||
    selectedSort.value !== "relevance"
  );

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: [
      "/search",
      activeQuery,
      imageURL,
      selectedCategory,
      selectedPriceRange,
      selectedSort.value,
    ],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.append("sort", selectedSort.value);
      if (activeQuery) params.append("q", activeQuery);
      if (selectedCategory !== "All") params.append("category", selectedCategory);
      if (selectedPriceRange.min > 0) params.append("min_price", selectedPriceRange.min.toString());
      if (selectedPriceRange.max > 0) params.append("max_price", selectedPriceRange.max.toString());

      let isBase64 = imageURL?.startsWith("data:");
      if (imageURL && !isBase64) {
        params.append("image_url", imageURL);
      }
      if (searchToken.current) {
        params.append("search_token", searchToken.current);
      }

      if (imageURL) {
        params.append("stream", "true");
        const headers = await getAuthHeaders();
        setStreamStatus("Connecting...");

        return new Promise<Product[]>((resolve, reject) => {
          let bodyPayload: any = {};
          if (isBase64 && !searchToken.current) {
            bodyPayload.base64_image = imageURL.replace(/^data:image\/[a-z]+;base64,/, "");
          }

          const es = new EventSource<"status" | "result" | "error">(
            `${BASE_URL}/search?${params.toString()}`,
            {
              method: "POST",
              headers: { ...headers, "Content-Type": "application/json" },
              body: JSON.stringify(bodyPayload),
            },
          );
          es.addEventListener("status", (e: any) => {
            setStreamStatus(e.data || "");
          });
          es.addEventListener("result", (e: any) => {
            try {
              const payload = JSON.parse(e.data || "{}");
              if (payload.search_token) searchToken.current = payload.search_token;
              if (typeof payload.remaining === "number") setRemaining(payload.remaining);
              resolve(payload.products as Product[]);
            } catch {
              resolve([]);
            } finally {
              es.close();
              setStreamStatus("");
            }
          });
          es.addEventListener("error", (e: any) => {
            if (e.data?.includes("limit reached")) {
              setShowPaywall(true);
            } else if (e.data) {
              Alert.alert("Search Error", e.data);
            }
            es.close();
            setStreamStatus("");
            reject(new Error("Streaming failed"));
          });
        });
      } else {
        try {
          const { data } = await http.get("/search", {
            params: Object.fromEntries(params.entries()),
          });
          if (typeof data.remaining === "number") setRemaining(data.remaining);
          return data.products as Product[];
        } catch (err) {
          if (err instanceof AxiosError && err.response?.status === 429) {
            setShowPaywall(true);
            return [];
          }
          throw err;
        }
      }
    },
    enabled: hasSearched,
    retry: false,
  });

  const products = showPaywall ? [] : (data ?? []);

  const commitSearch = useCallback(() => {
    setActiveQuery(draft.current.trim());
  }, []);

  const clearInput = useCallback(() => {
    draft.current = "";
    setHasDraft(false);
    setImageURL("");
    setRemaining(null);
    inputRef.current?.clear();
    inputRef.current?.focus();
  }, []);

  const handleImagePick = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.8,
        base64: true,
      });

      if (!result.canceled && result.assets[0]?.base64) {
        searchToken.current = "";
        setImageURL(`data:image/jpeg;base64,${result.assets[0].base64}`);
        setActiveQuery("");
        draft.current = "";
        setHasDraft(false);
        inputRef.current?.clear();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleClearFilters = useCallback(() => {
    setSelectedPriceRange(PRICE_RANGES[0]);
    setSelectedSort(SORT_OPTIONS[0]);
    setFilterVisible(false);
  }, [PRICE_RANGES]);

  const header = (
    <Box paddingBottom="s" backgroundColor="background">
      <Box paddingHorizontal="m" style={{ paddingTop: insets.top + 20 }}>
        <Box flexDirection="row" gap="s" alignItems="center" marginBottom="m">
          <Box flex={1}>
            <Box
              flexDirection="row"
              alignItems="center"
              backgroundColor="card"
              borderWidth={1}
              borderColor="muted"
              borderRadius="m"
              height={48}
              paddingHorizontal="m"
            >
              {imageURL ? (
                <Box width={24} height={24} borderRadius="s" overflow="hidden">
                  <Image
                    source={imageURL.startsWith("http") ? imageURL : `${IMAGE_CDN}${imageURL}`}
                    style={{ width: "100%", height: "100%" }}
                  />
                </Box>
              ) : (
                <MaterialIcons name="search" size={20} color={theme.colors.mutedForeground} />
              )}
              <TextInput
                ref={inputRef}
                style={{
                  flex: 1,
                  marginLeft: 10,
                  fontSize: 16,
                  color: theme.colors.foreground,
                  height: "100%",
                }}
                placeholder={
                  streamStatus
                    ? streamStatus
                    : imageURL
                      ? "Image search active"
                      : "What are you looking for?"
                }
                placeholderTextColor={theme.colors.mutedForeground}
                editable={!streamStatus}
                onChangeText={(v) => {
                  draft.current = v;
                  const next = v.length > 0;
                  if (next !== hasDraft) setHasDraft(next);
                  if (v.length > 0 && imageURL) setImageURL(""); // Clear image if typing
                }}
                onSubmitEditing={commitSearch}
                returnKeyType="search"
              />
              {!hasDraft && !imageURL && !streamStatus && (
                <TouchableOpacity onPress={handleImagePick} hitSlop={8}>
                  <MaterialIcons
                    name="photo-camera"
                    size={20}
                    color={theme.colors.mutedForeground}
                  />
                </TouchableOpacity>
              )}
              {(hasDraft || imageURL) && !streamStatus && (
                <TouchableOpacity onPress={clearInput} hitSlop={8}>
                  <MaterialIcons name="cancel" size={18} color={theme.colors.mutedForeground} />
                </TouchableOpacity>
              )}
            </Box>
          </Box>

          {imageURL && remaining !== null && (
            <Box backgroundColor="accent" px="s" py="xs" borderRadius="s">
              <Text variant="captionExtraBold" color="primary" fontSize={10}>
                {remaining} left
              </Text>
            </Box>
          )}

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

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingRight: 20 }}
        >
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <Pressable key={cat} onPress={() => setSelectedCategory(cat)}>
                <Box marginRight="s" marginBottom="s">
                  <Box
                    paddingHorizontal="m"
                    paddingVertical="s"
                    borderRadius="full"
                    backgroundColor={active ? "primary" : "transparent"}
                    borderWidth={1}
                    borderColor={active ? "primary" : "muted"}
                  >
                    <Text
                      variant={active ? "bodyBold" : "bodyMedium"}
                      fontSize={13}
                      color={active ? "primaryForeground" : "mutedForeground"}
                    >
                      {cat}
                    </Text>
                  </Box>
                </Box>
              </Pressable>
            );
          })}
        </ScrollView>
      </Box>
    </Box>
  );

  const renderItem = useCallback(
    ({ item }: { item: Product }) => (
      <Box padding="s" flex={1}>
        <TouchableOpacity
          onPress={() =>
            router.push({ pathname: `/product/[id]`, params: { id: item.ID.toString() } })
          }
          activeOpacity={0.8}
        >
          <Card
            variant="flat"
            padding="none"
            overflow="hidden"
            backgroundColor="card"
            borderRadius="m"
          >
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
                borderRadius="m"
              >
                <Text variant="captionBold" fontSize={12}>
                  {formatPrice(item.Currency, item.Price)}
                </Text>
              </Box>
            </Box>
            <Box padding="m">
              <Text variant="bodySemiBold" marginBottom="xs" numberOfLines={2} fontSize={14}>
                {item.Title}
              </Text>
              <Text
                variant="caption"
                color="mutedForeground"
                textTransform="capitalize"
                fontSize={12}
              >
                {item.Category}
              </Text>
            </Box>
          </Card>
        </TouchableOpacity>
      </Box>
    ),
    [],
  );

  const emptyState = (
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
                draft.current = tag;
                setHasDraft(true);
                inputRef.current?.setNativeProps({ text: tag });
                setActiveQuery(tag);
              }}
            >
              <Box
                paddingHorizontal="m"
                paddingVertical="s"
                borderRadius="full"
                backgroundColor="muted"
              >
                <Text variant="bodySemiBold" color="primary" fontSize={13}>
                  {tag}
                </Text>
              </Box>
            </TouchableOpacity>
          ))}
        </Box>
      )}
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
            ListEmptyComponent={isLoading ? <SearchSkeleton /> : emptyState}
            contentContainerStyle={{ paddingBottom: 20 }}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={refetch}
                tintColor={theme.colors.primary}
              />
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
