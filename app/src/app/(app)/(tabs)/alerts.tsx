import React, { useState, useRef, useCallback, useDeferredValue } from "react";
import {
  RefreshControl,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Image } from "expo-image";
import { AxiosError } from "axios";
import {
  BottomSheetModal,
  BottomSheetView,
  BottomSheetBackdrop,
  BottomSheetTextInput,
} from "@gorhom/bottom-sheet";

import { Box, Text } from "@/components/ui/primitives";
import { PriceAlert, Product, SearchProduct } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import { DesktopContainer } from "@/components/ui/container";
import { Theme } from "@/theme";
import { usePaywall } from "@/ctx/paywall";
import { MSG } from "@/utils/const";
import { AnyError } from "@/types/api";
import { toast } from "@/libs/toast";
import EmptyAlertsSvg from "@/assets/svg/undraw_empty_4zx0.svg";
import Await from "@/components/ui/await";
import http from "@/libs/http";

interface AlertResponse extends PriceAlert {
  Product: Product;
}

interface AlertsData {
  alerts: AlertResponse[];
}

export default function AlertsScreen() {
  const theme = useTheme<Theme>();
  const c = theme.colors;
  const queryClient = useQueryClient();
  const bottomSheetRef = useRef<BottomSheetModal>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const deferredQuery = useDeferredValue(searchQuery);

  const { show } = usePaywall();
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [targetPrice, setTargetPrice] = useState("");

  const closeBottomSheet = useCallback(() => {
    bottomSheetRef.current?.dismiss();
    setSelectedProduct(null);
    setSearchQuery("");
  }, []);

  const query = useQuery<AlertsData, AnyError>({
    queryKey: ["/alerts"],
  });

  const {
    data: bookmarksData,
    isLoading: isLoadingBookmarks,
    isError: isBookmarksError,
    fetchNextPage: fetchNextBookmarks,
    hasNextPage: hasNextBookmarks,
  } = useInfiniteQuery<{ page: number; products: Product[]; next: boolean }, AnyError>({
    queryKey: ["/bookmarks"],
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage.next ? lastPage.page + 1 : undefined),
  });

  const bookmarks = bookmarksData?.pages.flatMap((p) => p.products) || [];

  const {
    data: searchResults,
    isFetching: isSearching,
    isError: isSearchError,
  } = useQuery<{ products: SearchProduct[] }, Error, SearchProduct[]>({
    queryKey: [`/search?q=${deferredQuery}`],
    select: (data) => data.products || [],
    enabled: deferredQuery.length > 2,
  });

  const isLoadingSearch = isSearching || searchQuery !== deferredQuery;

  const createAlert = useMutation({
    mutationFn: async (payload: { pid: string; price: number }) => {
      const res = await http.post(`/product/${payload.pid}/alert`, { target_price: payload.price });
      return res.data;
    },
    onSuccess: (data) => {
      if (data?.alert) {
        queryClient.setQueryData<AlertsData>(["/alerts"], (old) => {
          if (!old) return old;
          const already = old.alerts.some((a) => a.ID === data.alert.ID);
          const newAlert = { ...data.alert, Product: selectedProduct || data.alert.Product };
          return { alerts: already ? old.alerts : [newAlert, ...old.alerts] };
        });
      }
    },
    onError: (err) => {
      const axiosErr = err as AxiosError<{ error: string }>;
      if (axiosErr.response?.status === 429) {
        show(MSG.PAYWALL.ALERTS);
      } else {
        toast.error(axiosErr.response?.data?.error || "Something went wrong");
      }
    },
    onSettled: () => closeBottomSheet(),
  });

  const renderItem = ({ item }: { item: AlertResponse }) => {
    const p = item.Product;
    if (!p) return null;
    const isTriggered = p.Price <= item.TargetPrice;

    return (
      <TouchableOpacity
        onPress={() =>
          router.push({
            pathname: "/product/[id]/history",
            params: {
              id: p.ID,
              title: p.Title,
              currentPrice: p.Price.toString(),
              currency: p.Currency,
            },
          })
        }
        activeOpacity={0.75}
      >
        <Box
          backgroundColor="card"
          marginBottom="m"
          borderRadius="m"
          padding="m"
          borderWidth={1}
          borderColor={isTriggered ? "primary" : "muted"}
        >
          <Box flexDirection="row" alignItems="center">
            <Box width={64} height={64} borderRadius="m" backgroundColor="muted" overflow="hidden">
              {p.Images?.[0] && (
                <Image
                  source={{ uri: p.Images[0] }}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                />
              )}
            </Box>

            <Box flex={1} marginLeft="m">
              <Text variant="bodySemiBold" fontSize={13} numberOfLines={2} lineHeight={18}>
                {p.Title}
              </Text>
              <Box flexDirection="row" alignItems="center" gap="s" marginTop="xs">
                <Text variant="captionExtraBold" color="primary" fontSize={13}>
                  {`${p.Currency} ${p.Price.toFixed(0)}`}
                </Text>
                <Box width={3} height={3} borderRadius="full" backgroundColor="mutedForeground" />
                <Text variant="caption" color="mutedForeground" fontSize={12}>
                  {`Target ${p.Currency} ${item.TargetPrice.toFixed(0)}`}
                </Text>
              </Box>
            </Box>

            <Box marginLeft="s" alignItems="center">
              {isTriggered ? (
                <Box backgroundColor="primary" px="s" py="xs" borderRadius="s">
                  <Text
                    variant="captionExtraBold"
                    color="primaryForeground"
                    fontSize={10}
                    letterSpacing={0.5}
                  >
                    DROP!
                  </Text>
                </Box>
              ) : (
                <Box
                  backgroundColor="accent"
                  width={32}
                  height={32}
                  borderRadius="full"
                  alignItems="center"
                  justifyContent="center"
                >
                  <MaterialIcons name="notifications-active" size={16} color={c.primary} />
                </Box>
              )}
            </Box>
          </Box>
        </Box>
      </TouchableOpacity>
    );
  };

  const ProductRow = ({
    p,
    onPress,
  }: {
    p: { ID: string; Title: string; Price: number | string; Currency: string; image: string };
    onPress: () => void;
  }) => (
    <TouchableOpacity onPress={onPress} activeOpacity={0.75}>
      <Box
        flexDirection="row"
        alignItems="center"
        paddingVertical="s"
        borderBottomWidth={1}
        borderColor="muted"
      >
        <Image source={{ uri: p.image }} style={styles.rowThumb} contentFit="cover" />
        <Box flex={1} marginLeft="m" marginRight="s">
          <Text variant="bodySemiBold" fontSize={13} numberOfLines={1}>
            {p.Title}
          </Text>
          <Text variant="captionBold" color="primary" fontSize={12} marginTop="xs">
            {`${p.Currency} ${Number(p.Price).toFixed(0)}`}
          </Text>
        </Box>
        <MaterialIcons name="chevron-right" size={18} color={c.mutedForeground} />
      </Box>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: c.background }}
      edges={["top", "left", "right"]}
    >
      <DesktopContainer>
        <Await state={query} fallback={<Skeleton />}>
          {({ alerts }) => (
            <>
              <Box flex={1} paddingHorizontal="m" paddingTop="m">
                <Box
                  flexDirection="row"
                  justifyContent="space-between"
                  alignItems="center"
                  marginBottom="l"
                >
                  <Box>
                    <Box flexDirection="row" alignItems="center" gap="s">
                      <Text variant="header" fontSize={26}>
                        Price Alerts
                      </Text>
                    </Box>
                    <Text variant="caption" color="mutedForeground">
                      {alerts?.length
                        ? `${alerts.length} item${alerts.length === 1 ? "" : "s"} tracked`
                        : "Items you're tracking"}
                    </Text>
                  </Box>
                  <TouchableOpacity onPress={() => bottomSheetRef.current?.present()} hitSlop={10}>
                    <Box
                      width={40}
                      height={40}
                      borderRadius="full"
                      backgroundColor="primary"
                      alignItems="center"
                      justifyContent="center"
                    >
                      <MaterialIcons name="add" size={24} color={c.primaryForeground} />
                    </Box>
                  </TouchableOpacity>
                </Box>

                <FlashList
                  data={alerts}
                  renderItem={renderItem}
                  keyExtractor={(item) => item.ID.toString()}
                  refreshControl={
                    <RefreshControl
                      refreshing={query.isRefetching}
                      onRefresh={query.refetch}
                      tintColor={c.primary}
                      colors={[c.primary]}
                    />
                  }
                  ListEmptyComponent={() => (
                    <Box
                      flex={1}
                      alignItems="center"
                      justifyContent="center"
                      paddingBottom="xxl"
                      marginTop="xxl"
                    >
                      <EmptyAlertsSvg width={220} height={160} />
                      <Text variant="subheader" marginTop="l" textAlign="center">
                        No active alerts
                      </Text>
                      <Text
                        variant="body"
                        color="mutedForeground"
                        textAlign="center"
                        marginTop="s"
                        paddingHorizontal="xl"
                      >
                        Set alerts on product pages or tap + to track a specific item.
                      </Text>
                      <Box marginTop="xl">
                        <Button
                          label="Track New Product"
                          onPress={() => bottomSheetRef.current?.present()}
                          block
                        />
                      </Box>
                    </Box>
                  )}
                  style={{ flex: 1 }}
                  contentContainerStyle={{ flexGrow: 1, paddingBottom: 100 }}
                />
              </Box>

              <BottomSheetModal
                ref={bottomSheetRef}
                index={0}
                enableDynamicSizing={false}
                snapPoints={["90%"]}
                enablePanDownToClose
                keyboardBehavior="interactive"
                android_keyboardInputMode="adjustResize"
                backdropComponent={(props) => (
                  <BottomSheetBackdrop
                    {...props}
                    disappearsOnIndex={-1}
                    appearsOnIndex={0}
                    opacity={0.5}
                  />
                )}
                backgroundStyle={{ backgroundColor: c.background }}
                handleIndicatorStyle={{ backgroundColor: c.muted }}
              >
                <BottomSheetView style={{ flex: 1 }}>
                  <Box
                    paddingHorizontal="m"
                    paddingBottom="m"
                    flexDirection="row"
                    justifyContent="space-between"
                    alignItems="center"
                    borderBottomWidth={1}
                    borderColor="muted"
                  >
                    <Box>
                      <Text variant="subheader" fontSize={20}>
                        {selectedProduct ? "Set Target Price" : "Track Product"}
                      </Text>
                      <Text variant="caption" color="mutedForeground" fontSize={12}>
                        {selectedProduct ? selectedProduct.Title : "Search or pick from bookmarks"}
                      </Text>
                    </Box>
                    <TouchableOpacity onPress={closeBottomSheet} hitSlop={10}>
                      <MaterialIcons name="close" size={22} color={c.foreground} />
                    </TouchableOpacity>
                  </Box>

                  <Box flex={1}>
                    {!selectedProduct ? (
                      <Box flex={1} padding="m">
                        <Box
                          flexDirection="row"
                          alignItems="center"
                          backgroundColor="card"
                          borderRadius="m"
                          borderWidth={1}
                          borderColor="muted"
                          paddingHorizontal="m"
                          marginBottom="l"
                        >
                          <MaterialIcons name="search" size={18} color={c.mutedForeground} />
                          <BottomSheetTextInput
                            style={{
                              flex: 1,
                              paddingVertical: 12,
                              marginLeft: 8,
                              includeFontPadding: false,
                              textAlignVertical: "center",
                              color: c.foreground,
                              fontSize: 15,
                              fontFamily: "Poppins_400Regular",
                            }}
                            placeholder="Search products to track…"
                            placeholderTextColor={c.mutedForeground}
                            autoCapitalize="none"
                            autoCorrect={false}
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                          />
                          {isLoadingSearch && <ActivityIndicator size="small" color={c.primary} />}
                        </Box>

                        <ScrollView showsVerticalScrollIndicator={false}>
                          {searchQuery.length > 2 ? (
                            <Box>
                              <Text
                                variant="captionBold"
                                fontSize={11}
                                letterSpacing={1}
                                color="mutedForeground"
                                textTransform="uppercase"
                                marginBottom="s"
                              >
                                Search Results
                              </Text>
                              {isLoadingSearch ? (
                                <ActivityIndicator style={{ marginTop: 20 }} color={c.primary} />
                              ) : isSearchError ? (
                                <Text
                                  variant="body"
                                  color="destructive"
                                  textAlign="center"
                                  marginTop="xl"
                                >
                                  Failed to load search results
                                </Text>
                              ) : searchResults && searchResults.length > 0 ? (
                                searchResults.map((p) => (
                                  <ProductRow
                                    key={p.ID}
                                    p={{
                                      ID: p.ID,
                                      Title: p.Title,
                                      Price: p.Price,
                                      Currency: p.Currency,
                                      image: p.Image,
                                    }}
                                    onPress={() => {
                                      setSelectedProduct({
                                        ID: p.ID,
                                        Title: p.Title,
                                        Brand: p.Brand,
                                        Price: Number(p.Price),
                                        Currency: p.Currency,
                                        Images: [p.Image],
                                        Category: p.Category,
                                        Available: true,
                                        FetchAt: new Date().toISOString(),
                                        URL: "",
                                      } as Product);
                                      setTargetPrice((Number(p.Price) * 0.9).toFixed(0));
                                    }}
                                  />
                                ))
                              ) : (
                                <Text
                                  variant="body"
                                  color="mutedForeground"
                                  textAlign="center"
                                  marginTop="xl"
                                >
                                  No products found for &quot;{searchQuery}&quot;
                                </Text>
                              )}
                            </Box>
                          ) : (
                            <Box>
                              <Text
                                variant="captionBold"
                                fontSize={11}
                                letterSpacing={1}
                                color="mutedForeground"
                                textTransform="uppercase"
                                marginBottom="s"
                              >
                                From Bookmarks
                              </Text>
                              {isLoadingBookmarks ? (
                                <ActivityIndicator style={{ marginTop: 20 }} color={c.primary} />
                              ) : isBookmarksError ? (
                                <Text
                                  variant="body"
                                  color="destructive"
                                  textAlign="center"
                                  marginTop="xl"
                                >
                                  Failed to load bookmarks
                                </Text>
                              ) : bookmarks && bookmarks.length > 0 ? (
                                bookmarks.map((p) => (
                                  <ProductRow
                                    key={p.ID}
                                    p={{
                                      ID: p.ID,
                                      Title: p.Title,
                                      Price: p.Price,
                                      Currency: p.Currency,
                                      image: p.Images?.[0] ?? "",
                                    }}
                                    onPress={() => {
                                      setSelectedProduct(p);
                                      setTargetPrice((p.Price * 0.9).toFixed(0));
                                    }}
                                  />
                                ))
                              ) : (
                                <Box alignItems="center" padding="xl" marginTop="l">
                                  <MaterialIcons name="bookmark-border" size={40} color={c.muted} />
                                  <Text
                                    variant="body"
                                    color="mutedForeground"
                                    textAlign="center"
                                    marginTop="m"
                                  >
                                    No bookmarks yet. Save products you like to track them here.
                                  </Text>
                                </Box>
                              )}
                              {hasNextBookmarks && (
                                <TouchableOpacity
                                  onPress={() => fetchNextBookmarks()}
                                  style={{ paddingVertical: 16, alignItems: "center" }}
                                >
                                  <Text variant="captionBold" color="primary">
                                    Load More
                                  </Text>
                                </TouchableOpacity>
                              )}
                            </Box>
                          )}
                        </ScrollView>
                      </Box>
                    ) : (
                      <Box flex={1} padding="l">
                        <Box
                          flexDirection="row"
                          alignItems="center"
                          backgroundColor="card"
                          borderRadius="m"
                          borderWidth={1}
                          borderColor="muted"
                          padding="m"
                          marginBottom="xl"
                        >
                          <Box
                            width={56}
                            height={56}
                            borderRadius="m"
                            backgroundColor="muted"
                            overflow="hidden"
                          >
                            <Image
                              source={{ uri: selectedProduct.Images?.[0] }}
                              style={{ width: "100%", height: "100%" }}
                              contentFit="cover"
                            />
                          </Box>
                          <Box flex={1} marginLeft="m">
                            <Text variant="bodySemiBold" fontSize={13} numberOfLines={2}>
                              {selectedProduct.Title}
                            </Text>
                            <Text
                              variant="captionBold"
                              color="primary"
                              fontSize={13}
                              marginTop="xs"
                            >
                              {`${selectedProduct.Currency} ${selectedProduct.Price}`}
                            </Text>
                          </Box>
                        </Box>

                        <Text
                          variant="captionBold"
                          fontSize={11}
                          letterSpacing={1}
                          color="mutedForeground"
                          textTransform="uppercase"
                          marginBottom="s"
                        >
                          Target Price ({selectedProduct.Currency})
                        </Text>
                        <Box
                          flexDirection="row"
                          alignItems="center"
                          backgroundColor="card"
                          borderRadius="m"
                          borderWidth={1}
                          borderColor="muted"
                          paddingHorizontal="m"
                          height={52}
                          marginBottom="xl"
                        >
                          <Text variant="bodySemiBold" color="mutedForeground" marginRight="s">
                            {selectedProduct.Currency}
                          </Text>
                          <BottomSheetTextInput
                            style={{
                              flex: 1,
                              fontSize: 20,
                              fontFamily: "Poppins_700Bold",
                              includeFontPadding: false,
                              textAlignVertical: "center",
                              color: c.foreground,
                            }}
                            keyboardType="numeric"
                            autoCorrect={false}
                            value={targetPrice}
                            onChangeText={setTargetPrice}
                            autoFocus
                          />
                        </Box>

                        <Box gap="s">
                          <Button
                            label="Start Tracking"
                            onPress={() =>
                              createAlert.mutate({
                                pid: selectedProduct.ID,
                                price: Number(targetPrice),
                              })
                            }
                            isLoading={createAlert.isPending}
                            block
                          />
                          <Button
                            variant="ghost"
                            label="Back to Search"
                            onPress={() => setSelectedProduct(null)}
                            block
                          />
                        </Box>
                      </Box>
                    )}
                  </Box>
                </BottomSheetView>
              </BottomSheetModal>
            </>
          )}
        </Await>
      </DesktopContainer>
    </SafeAreaView>
  );
}

function Skeleton() {
  const theme = useTheme<Theme>();
  const c = theme.colors;

  return (
    <Box flex={1} paddingHorizontal="m" paddingTop="m">
      <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="l">
        <Box>
          <Text variant="header" fontSize={26}>
            Price Alerts
          </Text>
          <Text variant="caption" color="mutedForeground">
            Items you&apos;re tracking
          </Text>
        </Box>
        <Box
          width={40}
          height={40}
          borderRadius="full"
          backgroundColor="primary"
          alignItems="center"
          justifyContent="center"
          style={{ opacity: 0.5 }}
        >
          <MaterialIcons name="add" size={24} color={c.primaryForeground} />
        </Box>
      </Box>

      <Box flex={1}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Box
            key={i}
            backgroundColor="card"
            marginBottom="m"
            borderRadius="m"
            padding="m"
            borderWidth={1}
            borderColor="muted"
          >
            <Box flexDirection="row" alignItems="center">
              <Box
                width={64}
                height={64}
                borderRadius="m"
                backgroundColor="muted"
                overflow="hidden"
              >
                <Shimmer width="100%" height="100%" borderRadius={0} />
              </Box>
              <Box flex={1} marginLeft="m">
                <Box marginBottom="xs">
                  <Shimmer width="90%" height={14} style={{ marginBottom: 4 }} />
                  <Shimmer width="60%" height={14} />
                </Box>
                <Box flexDirection="row" alignItems="center" gap="s" marginTop="xs">
                  <Shimmer width={60} height={14} />
                  <Box width={3} height={3} borderRadius="full" backgroundColor="mutedForeground" />
                  <Shimmer width={80} height={14} />
                </Box>
              </Box>
              <Box marginLeft="s">
                <Shimmer width={32} height={32} borderRadius={16} />
              </Box>
            </Box>
            <Box marginTop="m">
              <Box flexDirection="row" justifyContent="space-between" marginBottom="xs">
                <Shimmer width={80} height={10} />
                <Shimmer width={40} height={10} />
              </Box>
              <Shimmer width="100%" height={3} borderRadius={2} />
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

const styles = StyleSheet.create({
  rowThumb: { width: 44, height: 44, borderRadius: 8 },
});
