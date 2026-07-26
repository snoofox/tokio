import React, { useState } from "react";
import { ScrollView, ActivityIndicator, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import Constants from "expo-constants";
import { useIAP, Purchase } from "@/libs/iap";
import getCurrencySymbol from "@/utils/symbol";

import { Box, Text } from "@/components/ui/primitives";
import { ScreenHeader } from "@/components/ui/header";
import { Button } from "@/components/ui/button";
import { DesktopContainer } from "@/components/ui/container";
import { toast } from "@/libs/toast";
import http from "@/libs/http";
import { Pack, CreditsResponse, AnyError } from "@/types/api";
import { MaterialIcons } from "@expo/vector-icons";

export default function WalletScreen() {
  const theme = useTheme<Theme>();
  const c = theme.colors;
  const [purchasingPackId, setPurchasingPackId] = useState<number | null>(null);
  const queryClient = useQueryClient();

  const cardShadow = {
    shadowColor: c.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  };

  const packsQuery = useQuery<Pack[], AnyError>({ queryKey: ["/credits/packs"] });
  const creditsQuery = useQuery<CreditsResponse, AnyError>({ queryKey: ["/credits"] });

  const { requestPurchase, finishTransaction, fetchProducts } = useIAP({
    onPurchaseSuccess: async (purchase: Purchase) => {
      try {
        if (!purchasingPackId) throw new Error("No pack ID selected during purchase");

        await http.post("/credits/purchase", {
          platform: Platform.OS,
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

  const txs = creditsQuery.data?.transactions ?? [];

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
            {/* Digital Card (Balance) */}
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

              <Text variant="header" fontSize={72} lineHeight={80} color="foreground">
                {creditsQuery.data?.balance ?? 0}
              </Text>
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
                  {sortedPacks.map((pack) => {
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
                        <Box flexDirection="row" alignItems="center" gap="m" flex={1}>
                          <Box
                            width={44}
                            height={44}
                            borderRadius="m"
                            backgroundColor="muted"
                            alignItems="center"
                            justifyContent="center"
                          >
                            <MaterialIcons name="star-outline" size={24} color={c.foreground} />
                          </Box>
                          <Box flex={1}>
                            <Box flexDirection="row" alignItems="center" gap="s">
                              <Text variant="bodyBold" fontSize={16}>
                                {pack.Credits} Credits
                              </Text>
                              <Text variant="caption" color="primary">
                                (~{pack.Tokens.toLocaleString()} Energy)
                              </Text>
                            </Box>
                            <Text
                              variant="bodyMedium"
                              color="mutedForeground"
                              marginTop="xs"
                              numberOfLines={1}
                            >
                              {pack.Name}
                            </Text>
                          </Box>
                        </Box>

                        <Box paddingLeft="m" flexShrink={0}>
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

            {/* Transactions Section */}
            <Box>
              <Text variant="subheader" fontSize={20} marginBottom="m">
                Activity
              </Text>

              {creditsQuery.isPending && !creditsQuery.data ? (
                <Box paddingVertical="xl" alignItems="center">
                  <ActivityIndicator color={c.primary} />
                </Box>
              ) : txs.length === 0 ? (
                <Box
                  paddingVertical="xl"
                  alignItems="center"
                  backgroundColor="card"
                  borderRadius="m"
                  borderWidth={1}
                  borderColor="border"
                >
                  <Text variant="body" color="mutedForeground">
                    No transactions yet.
                  </Text>
                </Box>
              ) : (
                <Box
                  backgroundColor="card"
                  borderRadius="m"
                  borderWidth={1}
                  borderColor="border"
                  overflow="hidden"
                >
                  {txs.map((tx, idx) => {
                    const isPositive = tx.Delta > 0;
                    return (
                      <Box
                        key={tx.ID}
                        flexDirection="row"
                        justifyContent="space-between"
                        alignItems="center"
                        padding="m"
                        borderBottomWidth={idx < txs.length - 1 ? 1 : 0}
                        borderBottomColor="border"
                      >
                        <Box flexDirection="row" alignItems="center" gap="m">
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
                          <Box>
                            <Text variant="bodySemiBold" textTransform="capitalize">
                              {tx.Kind === "spend_tokens"
                                ? "Compute Energy"
                                : tx.Kind}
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
                        >
                          {isPositive ? "+" : ""}
                          {tx.Delta}
                        </Text>
                      </Box>
                    );
                  })}
                </Box>
              )}
            </Box>
          </ScrollView>
        </DesktopContainer>
      </Box>
    </SafeAreaView>
  );
}
