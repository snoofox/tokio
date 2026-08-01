import React, { useState, useRef, useCallback, useDeferredValue } from "react";
import {
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Platform,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "expo-router";
import { Image } from "expo-image";
import { AxiosError } from "axios";
import {
  BottomSheetModal,
  BottomSheetBackdrop,
  BottomSheetTextInput,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";

import { Box, Text } from "@/components/ui/primitives";
import { PriceAlert, Product, SearchProduct } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import { DesktopContainer } from "@/components/ui/container";
import { Theme } from "@/theme";
import { useLayout } from "@/hooks/use-layout";
import { AnyError } from "@/types/api";
import { toast } from "@/libs/toast";
import EmptyAlertsSvg from "@/assets/svg/undraw_empty_4zx0.svg";
import Await from "@/components/ui/await";
import http from "@/libs/http";

const InputComponent = Platform.OS === "web" ? TextInput : BottomSheetTextInput;

interface AlertResponse extends PriceAlert {
  Product: Product;
}

interface AlertsData {
  alerts: AlertResponse[];
}

export default function AlertsScreen() {
  const theme = useTheme<Theme>();
  const c = theme.colors;
  const { isDesktop, width: windowWidth } = useLayout();
  const queryClient = useQueryClient();
  const bottomSheetRef = useRef<BottomSheetModal>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const deferredQuery = useDeferredValue(searchQuery);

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
    data: likesData,
    isLoading: isLoadingLikes,
    isError: isLikesError,
    fetchNextPage: fetchNextLikes,
    hasNextPage: hasNextLikes,
  } = useInfiniteQuery<{ page: number; products: Product[]; next: boolean }, AnyError>({
    queryKey: ["/likes"],
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage.next ? lastPage.page + 1 : undefined),
  });

  const likes = likesData?.pages.flatMap((p) => p.products) || [];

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
          return {
            alerts: already
              ? old.alerts.map((a) => (a.ID === newAlert.ID ? newAlert : a))
              : [newAlert, ...old.alerts],
          };
        });
      }
    },
    onError: (err) => {
      const axiosErr = err as AxiosError<{ error: string }>;
      if (axiosErr.response?.status === 402) return;
      toast.error(axiosErr.response?.data?.error || "Something went wrong. Try again.");
    },
    onSettled: () => closeBottomSheet(),
  });

  const deleteAlert = useMutation({
    mutationFn: async (id: number) => {
      await http.delete(`/alerts/${id}`);
    },
    onSuccess: (_, id) => {
      queryClient.setQueryData<AlertsData>(["/alerts"], (old) => {
        if (!old) return old;
        return { alerts: old.alerts.filter((a) => a.ID !== id) };
      });
    },
    onError: (err) => {
      const axiosErr = err as AxiosError<{ error: string }>;
      toast.error(axiosErr.response?.data?.error || "Couldn't remove tracker");
    },
  });

  const renderItem = ({ item }: { item: AlertResponse }) => {
    const p = item.Product;
    if (!p) return null;
    const isTriggered = !item.IsActive || p.Price <= item.TargetPrice;

    return (
      <Box
        testID={`alert-card-${item.ID}`}
        backgroundColor="card"
        marginBottom="m"
        borderRadius="m"
        borderWidth={1}
        borderColor={isTriggered ? "primary" : "muted"}
        overflow="hidden"
      >
        <Link
          href={{
            pathname: "/product/[id]/history",
            params: {
              id: p.ID,
              title: p.Title,
              currentPrice: p.Price.toString(),
              currency: p.Currency,
            },
          }}
          asChild
        >
          <TouchableOpacity activeOpacity={0.75}>
            <Box flexDirection="row" alignItems="center" padding="m">
              <Box
                width={64}
                height={64}
                borderRadius="m"
                backgroundColor="muted"
                overflow="hidden"
              >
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
                    {`Your target: ${p.Currency} ${item.TargetPrice.toFixed(0)}`}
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
                      PRICE DROP
                    </Text>
                  </Box>
                ) : (
                  <Box
                    backgroundColor="accent"
                    px="s"
                    py="xs"
                    borderRadius="s"
                    flexDirection="row"
                    alignItems="center"
                    gap="xs"
                  >
                    <MaterialIcons name="lock" size={12} color={c.primary} />
                    <Text
                      variant="captionExtraBold"
                      color="primary"
                      fontSize={10}
                      letterSpacing={0.5}
                    >
                      Tracking
                    </Text>
                  </Box>
                )}
              </Box>
            </Box>
          </TouchableOpacity>
        </Link>
        <Box
          flexDirection="row"
          justifyContent="flex-end"
          gap="m"
          paddingHorizontal="m"
          paddingBottom="m"
        >
          <TouchableOpacity
            testID={`edit-alert-${item.ID}`}
            onPress={() => {
              setSelectedProduct(p);
              setTargetPrice(item.TargetPrice.toString());
              bottomSheetRef.current?.present();
            }}
            style={{
              paddingHorizontal: 16,
              paddingVertical: 8,
              backgroundColor: c.muted,
              borderRadius: 6,
            }}
          >
            <Text variant="captionBold" color="foreground">
              Edit
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID={`remove-alert-${item.ID}`}
            onPress={() => deleteAlert.mutate(item.ID)}
            style={{
              paddingHorizontal: 16,
              paddingVertical: 8,
              backgroundColor: c.destructive + "20",
              borderRadius: 6,
            }}
          >
            <Text variant="captionBold" color="destructive">
              Remove
            </Text>
          </TouchableOpacity>
        </Box>
      </Box>
    );
  };

  const ProductRow = ({
    p,
    onPress,
  }: {
    p: { ID: string; Title: string; Price: number | string; Currency: string; image: string };
    onPress: () => void;
  }) => (
    <TouchableOpacity testID={`product-row-${p.ID}`} onPress={onPress} activeOpacity={0.75}>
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
                        Price Tracker
                      </Text>
                    </Box>
                    <Text variant="caption" color="mutedForeground">
                      {alerts?.length
                        ? `${alerts.length} item${alerts.length === 1 ? "" : "s"} tracked`
                        : "Items you're tracking"}
                    </Text>
                  </Box>
                  <TouchableOpacity
                    testID="add-alert-btn"
                    onPress={() => bottomSheetRef.current?.present()}
                    hitSlop={10}
                  >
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
                        Nothing tracked yet
                      </Text>
                      <Text
                        variant="body"
                        color="mutedForeground"
                        textAlign="center"
                        marginTop="s"
                        paddingHorizontal="xl"
                      >
                        We&apos;ll notify you when it drops below your target price.
                      </Text>
                      <Box marginTop="xl">
                        <Button
                          label="Track New Product"
                          testID="track-new-btn"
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
                detached={isDesktop}
                bottomInset={isDesktop ? 60 : 0}
                style={
                  isDesktop ? { marginHorizontal: Math.max(0, (windowWidth - 600) / 2) } : undefined
                }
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
                onDismiss={() => {
                  setSelectedProduct(null);
                  setTargetPrice("");
                  setSearchQuery("");
                }}
              >
                <Box flex={1}>
                  <Box
                    paddingHorizontal="m"
                    paddingBottom="m"
                    flexDirection="row"
                    justifyContent="space-between"
                    alignItems="center"
                    borderBottomWidth={1}
                    borderColor="muted"
                  >
                    <Box flex={1} marginRight="m">
                      <Text variant="subheader" fontSize={20}>
                        {selectedProduct ? "Set Your Target Price" : "Track a Product"}
                      </Text>
                      <Text
                        variant="caption"
                        color="mutedForeground"
                        fontSize={12}
                        numberOfLines={2}
                      >
                        {selectedProduct ? selectedProduct.Title : "Search or pick from your likes"}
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
                          <InputComponent
                            testID="alert-search-input"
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

                        <BottomSheetScrollView showsVerticalScrollIndicator={false}>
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
                                Search results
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
                                  Couldn&apos;t load results.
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
                                  No results for &quot;{searchQuery}&quot;.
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
                                From your likes
                              </Text>
                              {isLoadingLikes ? (
                                <ActivityIndicator style={{ marginTop: 20 }} color={c.primary} />
                              ) : isLikesError ? (
                                <Text
                                  variant="body"
                                  color="destructive"
                                  textAlign="center"
                                  marginTop="xl"
                                >
                                  Couldn&apos;t load your liked items.
                                </Text>
                              ) : likes && likes.length > 0 ? (
                                likes.map((p) => (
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
                                  <MaterialIcons name="favorite-border" size={40} color={c.muted} />
                                  <Text
                                    variant="body"
                                    color="mutedForeground"
                                    textAlign="center"
                                    marginTop="m"
                                  >
                                    Like products to find them here quickly.
                                  </Text>
                                </Box>
                              )}
                              {hasNextLikes && (
                                <TouchableOpacity
                                  onPress={() => fetchNextLikes()}
                                  style={{ paddingVertical: 16, alignItems: "center" }}
                                >
                                  <Text variant="captionBold" color="primary">
                                    Load More
                                  </Text>
                                </TouchableOpacity>
                              )}
                            </Box>
                          )}
                        </BottomSheetScrollView>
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
                          Notify me when price drops below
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
                          <InputComponent
                            testID="target-price-input"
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
                        <Box
                          flexDirection="row"
                          alignItems="center"
                          gap="s"
                          marginBottom="l"
                          paddingHorizontal="xs"
                        >
                          <MaterialIcons name="lock-outline" size={16} color={c.primary} />
                          <Text variant="caption" color="mutedForeground" flex={1}>
                            Requires credits. Refunded if you cancel the price tracker.
                          </Text>
                        </Box>

                        <Box gap="s">
                          <Button
                            testID="start-tracking-btn"
                            label="Start Tracking"
                            onPress={() => {
                              const price = parseFloat(targetPrice);
                              if (!isNaN(price) && price > 0) {
                                createAlert.mutate({
                                  pid: selectedProduct.ID,
                                  price,
                                });
                              }
                            }}
                            isLoading={createAlert.isPending}
                            disabled={
                              isNaN(parseFloat(targetPrice)) ||
                              parseFloat(targetPrice) <= 0 ||
                              createAlert.isPending
                            }
                            block
                          />
                          <Button
                            variant="ghost"
                            label="Back"
                            onPress={() => setSelectedProduct(null)}
                            block
                          />
                        </Box>
                      </Box>
                    )}
                  </Box>
                </Box>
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
            Price Tracker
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
              <Shimmer width={64} height={64} borderRadius={8} />
              <Box flex={1} marginLeft="m" gap="s">
                <Shimmer width="80%" height={16} borderRadius={4} />
                <Shimmer width="50%" height={14} borderRadius={4} />
              </Box>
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
