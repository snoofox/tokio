import React, { useState, useRef } from "react";
import { ScrollView, ActivityIndicator, Platform, TouchableOpacity } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@shopify/restyle";
import {
  BottomSheetModal,
  BottomSheetFlatList,
  BottomSheetBackdrop,
  BottomSheetView,
  TouchableOpacity as BottomSheetTouchableOpacity,
} from "@gorhom/bottom-sheet";
import { Theme } from "@/theme";
import Constants from "expo-constants";
import { useIAP, Purchase } from "@/libs/iap";
import getCurrencySymbol from "@/utils/symbol";

import { Box, Text } from "@/components/ui/primitives";
import { ScreenHeader } from "@/components/ui/header";
import { Button } from "@/components/ui/button";
import { DesktopContainer } from "@/components/ui/container";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/libs/toast";
import http from "@/libs/http";
import { Pack, CreditsResponse, AnyError } from "@/types/api";
import { MaterialIcons } from "@expo/vector-icons";
import { useLayout } from "@/hooks/use-layout";

const formatNumber = (num: number, compact = false, maxDecimals = 2) => {
  if (num === undefined || num === null || isNaN(num)) return "0";
  const abs = Math.abs(num);

  if (compact && abs >= 1000) {
    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(num);
  }

  if (Number.isInteger(num)) return num.toLocaleString();
  let decimals = maxDecimals;
  if (abs > 0 && abs < 0.01) {
    decimals = 4;
  }
  const formatted = Number(num.toFixed(decimals));
  return formatted.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
};

const StatItem = ({ label, value }: { label: string; value: string | React.ReactNode }) => {
  return (
    <Box alignItems="center" flex={1}>
      <Text variant="subheader" color="primary" fontSize={20} textAlign="center">
        {value}
      </Text>
      <Text variant="captionSemiBold" color="mutedForeground" marginTop="xs" textAlign="center">
        {label}
      </Text>
    </Box>
  );
};

export default function WalletScreen() {
  const theme = useTheme<Theme>();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const { isDesktop, width: windowWidth } = useLayout();

  const [purchasingPackId, setPurchasingPackId] = useState<number | null>(null);
  const sheetRef = useRef<BottomSheetModal>(null);
  const queryClient = useQueryClient();

  const cardShadow = {
    shadowColor: c.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  };

  const packsQuery = useQuery<Pack[], AnyError>({ queryKey: ["/credits/packs"] });
  const creditsQuery = useInfiniteQuery<CreditsResponse, AnyError>({
    queryKey: ["/credits"],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const { data } = await http.get(`/credits?page=${pageParam}&limit=20`);
      return data;
    },
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.has_next ? allPages.length + 1 : undefined;
    },
  });

  const { requestPurchase, finishTransaction, fetchProducts } = useIAP({
    onPurchaseSuccess: async (purchase: Purchase) => {
      try {
        if (!purchasingPackId) throw new Error("No pack ID selected during purchase");

        await http.post("/credits/purchase", {
          platform: Platform.OS === "ios" ? "apple" : "google",
          transaction_id: purchase.transactionId || "",
          pack_id: purchasingPackId,
          purchase_token: purchase.purchaseToken,
          package_name: Constants.expoConfig?.android?.package || "com.tokio.app",
        });

        await finishTransaction({ purchase });
        setPurchasingPackId(null);
        toast.success("Credits added.");
        queryClient.invalidateQueries({ queryKey: ["/credits"] });
      } catch (err) {
        console.error(err);
        setPurchasingPackId(null);
        toast.error("Couldn't verify your purchase. Try again.");
      }
    },
  });

  const handlePurchase = async (pack: Pack) => {
    try {
      const sku = Platform.OS === "ios" ? pack.AppleID : pack.GoogleID;
      if (!sku) {
        toast.error("This pack isn't available on your device.");
        return;
      }

      setPurchasingPackId(pack.ID);
      await fetchProducts({ skus: [sku] });
      await requestPurchase({
        request: { apple: { sku }, google: { skus: [sku] } },
        type: "in-app",
      });
    } catch (err) {
      console.error(err);
      toast.error("Couldn't start purchase. Try again.");
      setPurchasingPackId(null);
    }
  };

  const sortedPacks = [...(packsQuery.data ?? [])].sort((a, b) => a.Price - b.Price);

  const txPages = creditsQuery.data?.pages ?? [];
  const txs = txPages.flatMap((p) => p.transactions);

  const balance = txPages[0]?.balance ?? 0;
  const totalSpent = txPages[0]?.total_spent ?? 0;
  const totalEnergyUsed = txPages[0]?.total_energy ?? 0;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: c.background }}
      edges={["bottom", "left", "right"]}
    >
      <Box flex={1} backgroundColor="background">
        <DesktopContainer maxWidth={600}>
          <ScreenHeader showBackButton />
          <ScrollView
            contentContainerStyle={{ padding: theme.spacing.l, paddingBottom: 120 }}
            showsVerticalScrollIndicator={false}
          >
            {/* Digital Card (Balance & Usage) */}
            <Box
              backgroundColor="card"
              borderRadius="l"
              borderWidth={1}
              borderTopWidth={4}
              borderColor="border"
              borderTopColor="primary"
              padding="xxl"
              marginBottom="xl"
              style={cardShadow}
            >
              <Box
                flexDirection="row"
                justifyContent="space-between"
                alignItems="center"
                gap="l"
                marginBottom="xl"
              >
                <Text
                  variant="bodySemiBold"
                  color="mutedForeground"
                  style={{ textTransform: "uppercase", letterSpacing: 1 }}
                >
                  Available Credits
                </Text>
                <Box backgroundColor="muted" padding="s" borderRadius="full">
                  <MaterialIcons name="account-balance-wallet" size={24} color={c.primary} />
                </Box>
              </Box>

              <Text
                variant="header"
                fontSize={72}
                lineHeight={80}
                color="foreground"
                marginBottom="xl"
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                {Number.isInteger(balance) ? (
                  balance
                ) : (
                  <>
                    {balance.toFixed(4).split(".")[0]}
                    <Text fontSize={40} color="mutedForeground">
                      .{balance.toFixed(4).split(".")[1]}
                    </Text>
                  </>
                )}
              </Text>

              <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="l">
                <StatItem label="Spent Credits" value={formatNumber(totalSpent, true)} />
                <Separator orientation="vertical" thickness={1} height={32} />
                <StatItem label="Energy Used" value={formatNumber(totalEnergyUsed, true)} />
              </Box>
            </Box>

            {/* Packs Section */}
            <Box marginBottom="xl">
              <Text variant="subheader" fontSize={20} marginBottom="m">
                Buy Credits
              </Text>

              {Platform.OS === "web" && (
                <Box
                  backgroundColor="muted"
                  padding="m"
                  borderRadius="m"
                  marginBottom="m"
                  flexDirection="row"
                  alignItems="center"
                  gap="m"
                >
                  <MaterialIcons name="info-outline" size={24} color={c.mutedForeground} />
                  <Box flex={1}>
                    <Text variant="body" color="mutedForeground">
                      Credits can only be purchased on mobile.
                    </Text>
                  </Box>
                </Box>
              )}

              {packsQuery.isPending && !packsQuery.data ? (
                <Box paddingVertical="xl" alignItems="center">
                  <ActivityIndicator color={c.primary} />
                </Box>
              ) : (
                <Box gap="m">
                  {sortedPacks
                    .filter((pack) => (Platform.OS === "ios" ? pack.AppleID : pack.GoogleID))
                    .map((pack) => {
                      const cleanName = pack.Name.replace(/\s*\[.*?\]\s*/g, "").trim();
                      return (
                        <Box
                          key={pack.ID}
                          backgroundColor="card"
                          borderWidth={1}
                          borderColor="border"
                          borderRadius="m"
                          padding="m"
                          flexDirection="row"
                          alignItems="center"
                          justifyContent="space-between"
                        >
                          <Box flexDirection="row" gap="m" flex={1}>
                            <Box
                              width={44}
                              height={44}
                              borderRadius="m"
                              backgroundColor="muted"
                              alignItems="center"
                              justifyContent="center"
                              marginTop="xs"
                            >
                              <MaterialIcons name="star-outline" size={24} color={c.foreground} />
                            </Box>
                            <Box flex={1}>
                              <Box
                                flexDirection="row"
                                alignItems="center"
                                gap="s"
                                marginBottom="xs"
                                flexWrap="wrap"
                              >
                                <Text variant="bodyBold" fontSize={16}>
                                  {pack.Credits} Credits
                                </Text>
                              </Box>
                              <Text variant="bodyMedium" color="mutedForeground" marginTop="xs">
                                {cleanName}
                              </Text>
                            </Box>
                          </Box>

                          <Box paddingLeft="m" flexShrink={0} alignSelf="flex-start" marginTop="xs">
                            <Button
                              label={`${getCurrencySymbol(pack.Currency)}${pack.Price}`}
                              variant="outline"
                              disabled={purchasingPackId !== null || Platform.OS === "web"}
                              isLoading={purchasingPackId === pack.ID}
                              onPress={() => handlePurchase(pack)}
                            />
                          </Box>
                        </Box>
                      );
                    })}
                </Box>
              )}
            </Box>

            {/* Transactions Trigger */}
            <Box>
              <TouchableOpacity activeOpacity={0.7} onPress={() => sheetRef.current?.present()}>
                <Box
                  backgroundColor="card"
                  borderRadius="m"
                  borderWidth={1}
                  borderColor="border"
                  flexDirection="row"
                  alignItems="center"
                  justifyContent="space-between"
                  padding="m"
                >
                  <Box flexDirection="row" alignItems="center">
                    <Box width={32} alignItems="center" marginRight="m">
                      <MaterialIcons name="history" size={20} color={c.mutedForeground} />
                    </Box>
                    <Text variant="bodyMedium" color="foreground">
                      View Transaction History
                    </Text>
                  </Box>
                  <MaterialIcons name="chevron-right" size={20} color={c.mutedForeground} />
                </Box>
              </TouchableOpacity>
            </Box>
          </ScrollView>
        </DesktopContainer>
      </Box>

      <BottomSheetModal
        ref={sheetRef}
        index={0}
        enableDynamicSizing={false}
        snapPoints={["50%", "90%"]}
        enablePanDownToClose
        detached={isDesktop}
        bottomInset={isDesktop ? 60 : 0}
        style={isDesktop ? { marginHorizontal: Math.max(0, (windowWidth - 600) / 2) } : undefined}
        backdropComponent={(props) => (
          <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.5} />
        )}
        backgroundStyle={{ backgroundColor: theme.colors.background }}
        handleIndicatorStyle={{ backgroundColor: theme.colors.muted }}
      >
        <BottomSheetView style={{ flex: 1 }}>
          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="space-between"
            paddingHorizontal="l"
            paddingTop="m"
            marginBottom="m"
          >
            <Text variant="bodyBold" fontSize={18}>
              Activity History
            </Text>
            <BottomSheetTouchableOpacity onPress={() => sheetRef.current?.dismiss()}>
              <MaterialIcons name="close" size={24} color={theme.colors.mutedForeground} />
            </BottomSheetTouchableOpacity>
          </Box>
          <Box flex={1}>
            <BottomSheetFlatList
              data={txs}
              keyExtractor={(item) => item.ID.toString()}
              contentContainerStyle={{
                paddingHorizontal: theme.spacing.m,
                paddingBottom: 40 + insets.bottom,
              }}
              onEndReached={() => {
                if (creditsQuery.hasNextPage && !creditsQuery.isFetchingNextPage) {
                  creditsQuery.fetchNextPage();
                }
              }}
              onEndReachedThreshold={0.5}
              ListEmptyComponent={
                creditsQuery.isPending && !creditsQuery.data ? (
                  <Box paddingVertical="xl" alignItems="center">
                    <ActivityIndicator color={c.primary} />
                  </Box>
                ) : (
                  <Box paddingVertical="xl" alignItems="center">
                    <MaterialIcons name="receipt-long" size={48} color={c.muted} />
                    <Text variant="body" color="mutedForeground" marginTop="m">
                      No transactions yet.
                    </Text>
                  </Box>
                )
              }
              ListFooterComponent={
                creditsQuery.isFetchingNextPage ? (
                  <Box paddingVertical="m" alignItems="center">
                    <ActivityIndicator color={c.primary} size="small" />
                  </Box>
                ) : null
              }
              renderItem={({ item: tx, index: idx }) => {
                const isPositive = tx.Delta > 0;
                return (
                  <Box
                    backgroundColor="card"
                    borderWidth={idx === 0 ? 1 : 0}
                    borderTopWidth={idx === 0 ? 1 : 0}
                    borderBottomWidth={1}
                    borderLeftWidth={1}
                    borderRightWidth={1}
                    borderTopLeftRadius={idx === 0 ? "m" : undefined}
                    borderTopRightRadius={idx === 0 ? "m" : undefined}
                    borderBottomLeftRadius={idx === txs.length - 1 ? "m" : undefined}
                    borderBottomRightRadius={idx === txs.length - 1 ? "m" : undefined}
                    borderColor="border"
                    flexDirection="row"
                    justifyContent="space-between"
                    alignItems="center"
                    padding="m"
                  >
                    <Box flexDirection="row" alignItems="center" gap="m" flex={1}>
                      <Box
                        width={36}
                        height={36}
                        borderRadius="full"
                        backgroundColor="muted"
                        alignItems="center"
                        justifyContent="center"
                      >
                        <MaterialIcons
                          name={isPositive ? "arrow-upward" : "arrow-downward"}
                          size={18}
                          color={isPositive ? c.primary : c.foreground}
                        />
                      </Box>
                      <Box flex={1}>
                        <Text variant="bodySemiBold" textTransform="capitalize">
                          {tx.Kind === "spend_tokens" ? "Compute Energy" : tx.Kind}
                        </Text>
                        <Text variant="caption" color="mutedForeground" marginTop="xs">
                          {new Date(tx.CreatedAt).toLocaleDateString()}
                          {tx.Kind === "spend_tokens" && tx.Metadata?.tokens
                            ? ` • ${tx.Metadata.tokens.toLocaleString()} Energy`
                            : ""}
                        </Text>
                      </Box>
                    </Box>
                    <Text
                      variant="bodyBold"
                      fontSize={16}
                      color={isPositive ? "primary" : "foreground"}
                      marginLeft="m"
                    >
                      {isPositive ? "+" : ""}
                      {tx.Delta}
                    </Text>
                  </Box>
                );
              }}
            />
          </Box>
        </BottomSheetView>
      </BottomSheetModal>
    </SafeAreaView>
  );
}
