import React, { useCallback, useState, useEffect } from "react";
import {
  RefreshControl,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
  StyleSheet,
  View,
} from "react-native";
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
import { Theme } from "@/theme";
import { ShadowBox } from "@/components/ui/shadow-box";
import http from "@/utils/http";
import { PriceAlert, Product, SearchProduct } from "@/types/api";
import { IMAGE_CDN } from "@/utils/cfg";
import { Button } from "@/components/ui/button";
import TrackedSkeleton from "@/components/skeletons/tracked-skeleton";
import EmptyAlertsSvg from "@/assets/svg/undraw_empty_4zx0.svg";
import { DesktopContainer } from "@/components/desktop-container";
import { Paywall } from "@/components/ui/paywall";

interface AlertWithProduct extends PriceAlert {
  Product: Product;
}

export default function AlertsScreen() {
  const { width, height: SCREEN_HEIGHT } = useWindowDimensions();
  const theme = useTheme<Theme>();
  const queryClient = useQueryClient();

  const isDesktop = width >= 768;
  const drawerWidth = isDesktop ? 450 : width;

  const [isTrackModalVisible, setIsTrackModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showPaywall, setShowPaywall] = useState(false);

  // Animation values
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

  // For the second step of tracking
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [targetPrice, setTargetPrice] = useState("");

  const {
    data: alerts,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery<AlertWithProduct[]>({
    queryKey: ["/alerts"],
    queryFn: async () => (await http.get("/alerts")).data,
  });

  const { data: bookmarks, isLoading: isLoadingBookmarks } = useQuery<Product[]>({
    queryKey: ["/bookmarks"],
    queryFn: async () => (await http.get("/bookmarks")).data,
    enabled: isTrackModalVisible,
  });

  const { data: searchResults, isFetching: isSearching } = useQuery<SearchProduct[]>({
    queryKey: ["search-quick", searchQuery],
    queryFn: async () => {
      if (!searchQuery) return [];
      const res = await http.get(`/search?q=${searchQuery}`);
      return res.data.products;
    },
    enabled: isTrackModalVisible && searchQuery.length > 2,
  });

  const createAlert = useMutation({
    mutationFn: async (data: { pid: string; price: number }) => {
      await http.post(`/product/${data.pid}/alert`, { target_price: data.price });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/alerts"] });
      closeDrawer();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    onError: (err: AxiosError) => {
      if (err.response?.status === 403) {
        setShowPaywall(true);
      }
    },
  });

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const renderItem = ({ item }: { item: AlertWithProduct }) => {
    const p = item.Product;
    const isTriggered = p.Price <= item.TargetPrice;
    const firstImage = p.Images?.[0];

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
        activeOpacity={0.8}
      >
        <ShadowBox
          backgroundColor="card"
          marginBottom="m"
          borderRadius="m"
          padding="m"
          offset={3}
          borderColor={isTriggered ? "primary" : "border"}
        >
          <Box flexDirection="row" alignItems="center">
            <Box
              width={60}
              height={60}
              borderRadius="s"
              backgroundColor="muted"
              overflow="hidden"
              borderWidth={1}
              borderColor="border"
            >
              {firstImage && (
                <Image
                  source={`${IMAGE_CDN}${firstImage}`}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                />
              )}
            </Box>

            <Box flex={1} marginLeft="m">
              <Text variant="body" fontWeight="700" numberOfLines={1}>
                {p.Title}
              </Text>
              <Box flexDirection="row" alignItems="center" marginTop="xs">
                <Text variant="caption" fontWeight="800" color="primary">
                  {p.Currency}
                  {p.Price.toFixed(0)}
                </Text>
                <Box
                  width={4}
                  height={4}
                  borderRadius="full"
                  backgroundColor="mutedForeground"
                  marginHorizontal="s"
                />
                <Text variant="caption" color="mutedForeground">
                  Target: {p.Currency}
                  {item.TargetPrice.toFixed(0)}
                </Text>
              </Box>
            </Box>

            {isTriggered ? (
              <Box
                backgroundColor="primary"
                paddingHorizontal="s"
                paddingVertical="xs"
                borderRadius="s"
              >
                <Text variant="caption" color="primaryForeground" fontWeight="800" fontSize={10}>
                  DROP!
                </Text>
              </Box>
            ) : (
              <MaterialIcons name="notifications-active" size={20} color={theme.colors.primary} />
            )}
          </Box>
        </ShadowBox>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right"]}
    >
      <DesktopContainer>
        <Box flex={1} paddingHorizontal="m" paddingTop="m">
          <Box
            flexDirection="row"
            justifyContent="space-between"
            alignItems="flex-start"
            marginBottom="l"
          >
            <Box>
              <Text variant="header" fontSize={28}>
                Price Alerts
              </Text>
              <Text variant="body" color="mutedForeground">
                Items you&apos;re currently tracking
              </Text>
            </Box>
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setIsTrackModalVisible(true);
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Box
                width={40}
                height={40}
                borderRadius="full"
                backgroundColor="primary"
                alignItems="center"
                justifyContent="center"
                style={{
                  shadowColor: theme.colors.primary,
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.3,
                  shadowRadius: 4,
                  elevation: 4,
                }}
              >
                <MaterialIcons name="add" size={24} color={theme.colors.primaryForeground} />
              </Box>
            </TouchableOpacity>
          </Box>

          {isLoading ? (
            <TrackedSkeleton />
          ) : (
            <FlashList
              data={alerts}
              renderItem={renderItem}
              refreshControl={
                <RefreshControl
                  refreshing={isRefetching}
                  onRefresh={onRefresh}
                  tintColor={theme.colors.primary}
                  colors={[theme.colors.primary]}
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
                  <EmptyAlertsSvg width={240} height={180} />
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
                      paddingHorizontal="xxl"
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

      {/* Quick Track Drawer */}
      <Modal
        visible={isTrackModalVisible}
        transparent={true}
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
                backgroundColor: theme.colors.background,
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
              {!isDesktop && <View style={styles.handle} />}
              <Box
                padding="m"
                flexDirection="row"
                justifyContent="space-between"
                alignItems="center"
              >
                <Text variant="subheader">Track Product</Text>
                <TouchableOpacity onPress={closeDrawer}>
                  <MaterialIcons name="close" size={28} color={theme.colors.foreground} />
                </TouchableOpacity>
              </Box>

              <Box flex={1}>
                {!selectedProduct ? (
                  <Box flex={1} padding="m">
                    <Box
                      flexDirection="row"
                      alignItems="center"
                      backgroundColor="muted"
                      borderRadius="m"
                      paddingHorizontal="m"
                      marginBottom="m"
                    >
                      <MaterialIcons name="search" size={20} color={theme.colors.mutedForeground} />
                      <TextInput
                        style={{
                          flex: 1,
                          paddingVertical: 12,
                          marginLeft: 8,
                          color: theme.colors.foreground,
                          fontSize: 16,
                        }}
                        placeholder="Search products to track..."
                        placeholderTextColor={theme.colors.mutedForeground}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                      />
                      {isSearching && (
                        <ActivityIndicator size="small" color={theme.colors.primary} />
                      )}
                    </Box>

                    <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
                      {searchQuery.length > 2 ? (
                        <Box>
                          <Text variant="caption" marginBottom="s" fontWeight="700">
                            SEARCH RESULTS
                          </Text>
                          {searchResults && searchResults.length > 0 ? (
                            searchResults.map((p) => (
                              <TouchableOpacity
                                key={p.ID}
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
                              >
                                <Box
                                  flexDirection="row"
                                  alignItems="center"
                                  paddingVertical="s"
                                  borderBottomWidth={1}
                                  borderColor="muted"
                                >
                                  <Image
                                    source={`${IMAGE_CDN}${p.Image}`}
                                    style={{ width: 40, height: 40, borderRadius: 4 }}
                                  />
                                  <Box marginLeft="m" flex={1}>
                                    <Text
                                      variant="body"
                                      fontSize={14}
                                      fontWeight="700"
                                      numberOfLines={1}
                                    >
                                      {p.Title}
                                    </Text>
                                    <Text variant="caption" color="primary">
                                      {p.Currency}
                                      {p.Price}
                                    </Text>
                                  </Box>
                                </Box>
                              </TouchableOpacity>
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
                          <Text variant="caption" marginBottom="s" fontWeight="700">
                            FROM YOUR BOOKMARKS
                          </Text>
                          {isLoadingBookmarks ? (
                            <ActivityIndicator
                              style={{ marginTop: 20 }}
                              color={theme.colors.primary}
                            />
                          ) : bookmarks && bookmarks.length > 0 ? (
                            bookmarks.map((p) => (
                              <TouchableOpacity
                                key={p.ID}
                                onPress={() => {
                                  setSelectedProduct(p);
                                  setTargetPrice((p.Price * 0.9).toFixed(0));
                                }}
                              >
                                <Box
                                  flexDirection="row"
                                  alignItems="center"
                                  paddingVertical="s"
                                  borderBottomWidth={1}
                                  borderColor="muted"
                                >
                                  <Image
                                    source={`${IMAGE_CDN}${p.Images?.[0]}`}
                                    style={{ width: 40, height: 40, borderRadius: 4 }}
                                  />
                                  <Box marginLeft="m" flex={1}>
                                    <Text
                                      variant="body"
                                      fontSize={14}
                                      fontWeight="700"
                                      numberOfLines={1}
                                    >
                                      {p.Title}
                                    </Text>
                                    <Text variant="caption" color="primary">
                                      {p.Currency}
                                      {p.Price}
                                    </Text>
                                  </Box>
                                </Box>
                              </TouchableOpacity>
                            ))
                          ) : (
                            <Box alignItems="center" padding="xl" marginTop="l">
                              <MaterialIcons
                                name="bookmark-border"
                                size={48}
                                color={theme.colors.muted}
                              />
                              <Text
                                variant="body"
                                color="mutedForeground"
                                textAlign="center"
                                marginTop="m"
                              >
                                No bookmarked items found. Bookmark products you like to track them
                                here.
                              </Text>
                            </Box>
                          )}
                        </Box>
                      )}
                    </ScrollView>
                  </Box>
                ) : (
                  <Box flex={1} padding="xl" alignItems="center" justifyContent="center">
                    <Box
                      width={120}
                      height={120}
                      borderRadius="m"
                      overflow="hidden"
                      marginBottom="l"
                    >
                      <Image
                        source={`${IMAGE_CDN}${selectedProduct.Images?.[0]}`}
                        style={{ width: "100%", height: "100%" }}
                      />
                    </Box>
                    <Text variant="subheader" textAlign="center" marginBottom="s">
                      {selectedProduct.Title}
                    </Text>
                    <Text variant="body" color="mutedForeground" marginBottom="xl">
                      Current Price: {selectedProduct.Currency}
                      {selectedProduct.Price}
                    </Text>

                    <Box width="100%" maxWidth={300}>
                      <Text variant="caption" fontWeight="700" marginBottom="s">
                        TARGET PRICE ({selectedProduct.Currency})
                      </Text>
                      <TextInput
                        style={{
                          backgroundColor: theme.colors.muted,
                          borderRadius: theme.borderRadii.m,
                          padding: 16,
                          fontSize: 20,
                          fontWeight: "800",
                          color: theme.colors.foreground,
                          textAlign: "center",
                          marginBottom: 24,
                        }}
                        keyboardType="numeric"
                        value={targetPrice}
                        onChangeText={setTargetPrice}
                        autoFocus
                      />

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
                        marginTop="s"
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

      <Paywall isVisible={showPaywall} onClose={() => setShowPaywall(false)} />
    </SafeAreaView>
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
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 24,
    overflow: "hidden",
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: "#ccc",
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 12,
  },
});
