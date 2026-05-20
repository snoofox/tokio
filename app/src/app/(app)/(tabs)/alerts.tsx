import React, { useCallback, useState, useEffect } from "react";
import {
  RefreshControl,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  View,
} from "react-native";
import { useLayout } from "@/hooks/use-layout";
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { AxiosError } from "axios";

import { Box, Text } from "@/components/ui/primitives";
import { PriceAlert, Product, SearchProduct } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import EmptyAlertsSvg from "@/assets/svg/undraw_empty_4zx0.svg";
import { DesktopContainer } from "@/components/ui/container";
import { Paywall } from "@/components/ui/paywall";
import { Theme } from "@/theme";
import http from "@/libs/http";

interface AlertWithProduct extends PriceAlert {
  Product: Product;
}

export default function AlertsScreen() {
  const { width, height: SCREEN_HEIGHT, isDesktop } = useLayout();
  const theme = useTheme<Theme>();
  const c = theme.colors;
  const queryClient = useQueryClient();
  const drawerWidth = isDesktop ? 450 : width;

  const [isTrackModalVisible, setIsTrackModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showPaywall, setShowPaywall] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [targetPrice, setTargetPrice] = useState("");

  const offset = useSharedValue(isDesktop ? drawerWidth : SCREEN_HEIGHT);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (isTrackModalVisible) {
      offset.value = withTiming(0, { duration: 300 });
      backdropOpacity.value = withTiming(1, { duration: 300 });
    } else {
      offset.value = withTiming(isDesktop ? drawerWidth : SCREEN_HEIGHT, { duration: 250 });
      backdropOpacity.value = withTiming(0, { duration: 250 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTrackModalVisible, isDesktop, drawerWidth, SCREEN_HEIGHT]);

  const drawerStyle = useAnimatedStyle(() => ({
    transform: [isDesktop ? { translateX: offset.value } : { translateY: offset.value }],
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const closeDrawer = () => {
    setIsTrackModalVisible(false);
    setTimeout(() => {
      setSelectedProduct(null);
      setSearchQuery("");
    }, 300);
  };

  const {
    data: alertsData,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery<{ alerts: AlertWithProduct[]; remaining: number }>({
    queryKey: ["/alerts"],
    queryFn: async () => (await http.get("/alerts")).data,
  });

  const alerts = alertsData?.alerts || [];
  const remaining = alertsData?.remaining;

  const { data: bookmarks, isLoading: isLoadingBookmarks } = useQuery<Product[]>({
    queryKey: ["/bookmarks"],
    queryFn: async () => (await http.get("/bookmarks")).data,
    enabled: isTrackModalVisible,
  });

  const { data: searchResults, isFetching: isSearching } = useQuery<SearchProduct[]>({
    queryKey: ["search-quick", searchQuery],
    queryFn: async () => {
      if (!searchQuery) return [];
      return (await http.get(`/search?q=${searchQuery}`)).data.products;
    },
    enabled: isTrackModalVisible && searchQuery.length > 2,
  });

  const createAlert = useMutation({
    mutationFn: async (data: { pid: string; price: number }) => {
      const res = await http.post(`/product/${data.pid}/alert`, { target_price: data.price });
      return res.data;
    },
    onSuccess: (data) => {
      if (typeof data.remaining === "number") {
        queryClient.setQueryData<{ alerts: AlertWithProduct[]; remaining: number }>(
          ["/alerts"],
          (old) => (old ? { ...old, remaining: data.remaining } : old),
        );
      }
      queryClient.invalidateQueries({ queryKey: ["/alerts"] });
      closeDrawer();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    onError: (err: AxiosError) => {
      if (err.response?.status === 429) setShowPaywall(true);
    },
  });

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const renderItem = ({ item }: { item: AlertWithProduct }) => {
    const p = item.Product;
    if (!p) return null;
    const isTriggered = p.Price <= item.TargetPrice;
    const pctOff = ((Math.abs(p.Price - item.TargetPrice) / item.TargetPrice) * 100).toFixed(0);

    return (
      <TouchableOpacity
        onPress={() =>
          router.push({
            pathname: "/product/[id]/price-history",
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
            {/* Thumbnail */}
            <Box width={64} height={64} borderRadius="m" backgroundColor="muted" overflow="hidden">
              {p.Images?.[0] && (
                <Image
                  source={p.Images?.[0]}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                />
              )}
            </Box>

            {/* Info */}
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

            {/* Status */}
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

          {!isTriggered && (
            <Box marginTop="m">
              <Box flexDirection="row" justifyContent="space-between" marginBottom="xs">
                <Text variant="caption" color="mutedForeground" fontSize={10}>
                  Progress to target
                </Text>
                <Text variant="captionBold" color="mutedForeground" fontSize={10}>
                  {`${pctOff}% away`}
                </Text>
              </Box>
              <Box height={3} backgroundColor="muted" borderRadius="full" overflow="hidden">
                <Box
                  height={3}
                  borderRadius="full"
                  backgroundColor="primary"
                  style={{
                    width: `${Math.min(100, Math.max(0, (item.TargetPrice / p.Price) * 100))}%`,
                  }}
                />
              </Box>
            </Box>
          )}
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
        <Image source={p.image} style={styles.rowThumb} contentFit="cover" />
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
        <Box flex={1} paddingHorizontal="m" paddingTop="m">
          {/* Header */}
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
                {remaining != null && (
                  <Box backgroundColor="accent" px="s" py="xs" borderRadius="s">
                    <Text variant="captionExtraBold" color="primary" fontSize={10}>
                      {remaining} left
                    </Text>
                  </Box>
                )}
              </Box>
              <Text variant="caption" color="mutedForeground">
                {alerts?.length
                  ? `${alerts.length} item${alerts.length === 1 ? "" : "s"} tracked`
                  : "Items you're tracking"}
              </Text>
            </Box>
            <TouchableOpacity onPress={() => setIsTrackModalVisible(true)} hitSlop={10}>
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

          {isLoading ? (
            <Skeleton />
          ) : (
            <FlashList
              data={alerts}
              renderItem={renderItem}
              keyExtractor={(item) => item.ID.toString()}
              refreshControl={
                <RefreshControl
                  refreshing={isRefetching}
                  onRefresh={onRefresh}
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
                      onPress={() => setIsTrackModalVisible(true)}
                      block
                    />
                  </Box>
                </Box>
              )}
              style={{ flex: 1 }}
              contentContainerStyle={{ flexGrow: 1, paddingBottom: 100 }}
            />
          )}
        </Box>
      </DesktopContainer>

      <Modal
        visible={isTrackModalVisible}
        transparent
        animationType="none"
        onRequestClose={closeDrawer}
      >
        <View
          style={[
            styles.overlay,
            isDesktop && { flexDirection: "row", justifyContent: "flex-end" },
          ]}
        >
          <Animated.View style={[styles.backdrop, backdropStyle]}>
            <TouchableOpacity
              activeOpacity={1}
              onPress={closeDrawer}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>

          <Animated.View
            style={[
              styles.drawer,
              {
                backgroundColor: c.background,
                width: drawerWidth,
                height: isDesktop ? "100%" : "90%",
                maxHeight: isDesktop ? "100%" : "90%",
                bottom: 0,
                top: isDesktop ? 0 : undefined,
                right: isDesktop ? 0 : undefined,
                borderTopLeftRadius: 24,
                borderBottomLeftRadius: isDesktop ? 24 : 0,
                borderTopRightRadius: isDesktop ? 0 : 24,
              },
              drawerStyle,
            ]}
          >
            <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
              {!isDesktop && <View style={[styles.handle, { backgroundColor: c.muted }]} />}

              {/* Drawer header */}
              <Box
                paddingHorizontal="m"
                paddingVertical="m"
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
                <TouchableOpacity onPress={closeDrawer} hitSlop={10}>
                  <MaterialIcons name="close" size={22} color={c.foreground} />
                </TouchableOpacity>
              </Box>

              <Box flex={1}>
                {!selectedProduct ? (
                  <Box flex={1} padding="m">
                    {/* Search bar */}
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
                      <TextInput
                        style={{
                          flex: 1,
                          paddingVertical: 12,
                          marginLeft: 8,
                          color: c.foreground,
                          fontSize: 15,
                          fontFamily: "Poppins_400Regular",
                        }}
                        placeholder="Search products to track…"
                        placeholderTextColor={c.mutedForeground}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                      />
                      {isSearching && <ActivityIndicator size="small" color={c.primary} />}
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
                          {searchResults && searchResults.length > 0 ? (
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
                        </Box>
                      )}
                    </ScrollView>
                  </Box>
                ) : (
                  <Box flex={1} padding="l">
                    {/* Product card */}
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
                          source={selectedProduct.Images?.[0]}
                          style={{ width: "100%", height: "100%" }}
                          contentFit="cover"
                        />
                      </Box>
                      <Box flex={1} marginLeft="m">
                        <Text variant="bodySemiBold" fontSize={13} numberOfLines={2}>
                          {selectedProduct.Title}
                        </Text>
                        <Text variant="captionBold" color="primary" fontSize={13} marginTop="xs">
                          {`${selectedProduct.Currency} ${selectedProduct.Price}`}
                        </Text>
                      </Box>
                    </Box>

                    {/* Target price input */}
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
                      <TextInput
                        style={{
                          flex: 1,
                          fontSize: 20,
                          fontFamily: "Poppins_700Bold",
                          color: c.foreground,
                        }}
                        keyboardType="numeric"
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
            </SafeAreaView>
          </Animated.View>
        </View>
      </Modal>

      <Paywall
        isVisible={showPaywall}
        onClose={() => setShowPaywall(false)}
        title="Alert Limit Reached"
        description="You've reached your limit for active price alerts. Upgrade to Tokio Pro to track unlimited products and never miss a deal."
      />
    </SafeAreaView>
  );
}

function Skeleton() {
  return (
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
            {/* Thumbnail */}
            <Box width={64} height={64} borderRadius="m" backgroundColor="muted" overflow="hidden">
              <Shimmer width="100%" height="100%" borderRadius={0} />
            </Box>

            {/* Info */}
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

            {/* Status */}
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
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  drawer: {
    position: "absolute",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
    overflow: "hidden",
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 4,
  },
  rowThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
  },
});
