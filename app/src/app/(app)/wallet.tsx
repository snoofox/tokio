import React, { useState } from "react";
import { ScrollView, View, ActivityIndicator, Platform, useWindowDimensions } from "react-native";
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
import { toast } from "@/libs/toast";
import http from "@/libs/http";
import { Pack, CreditsResponse, AnyError } from "@/types/api";
import { MaterialIcons } from "@expo/vector-icons";

export default function WalletScreen() {
  const theme = useTheme<Theme>();
  const c = theme.colors;
  const [purchasingPackId, setPurchasingPackId] = useState<number | null>(null);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const queryClient = useQueryClient();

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
        toast.success("Credits added successfully!");
        packsQuery.refetch();
        creditsQuery.refetch();
        queryClient.invalidateQueries({ queryKey: ["/credits"] });
      } catch (err) {
        console.error(err);
        toast.error("Failed to verify purchase.");
      }
    },
  });

  const handlePurchase = async (pack: Pack) => {
    try {
      const sku = Platform.OS === "ios" ? pack.AppleID : pack.GoogleID;
      if (!sku) {
        toast.error("Pack not available on this platform");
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
      toast.error("Could not start purchase");
      setPurchasingPackId(null);
    }
  };

  const sortedPacks = packsQuery.data ? [...packsQuery.data].sort((a, b) => a.Price - b.Price) : [];
  const popId =
    sortedPacks.length >= 2 ? sortedPacks[Math.min(1, sortedPacks.length - 1)].ID : null;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: c.background }}
      edges={["bottom", "left", "right"]}
    >
      <ScreenHeader showBackButton title="Wallet" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        <Box width="100%" maxWidth={1200} alignSelf="center" paddingHorizontal="xl">
          {/* Balance Section */}
          <Box marginBottom="xxl" alignItems="center" paddingTop="l">
            <Box
              backgroundColor="card"
              padding="xxl"
              borderRadius="l"
              borderWidth={1}
              borderColor="border"
              alignItems="center"
              width="100%"
              maxWidth={400}
            >
              <Text
                variant="captionBold"
                color="mutedForeground"
                textTransform="uppercase"
                letterSpacing={2}
                marginBottom="s"
              >
                Current Balance
              </Text>
              <Text variant="header" fontSize={64} lineHeight={72}>
                {creditsQuery.data?.balance ?? 0}
              </Text>
              <Text variant="bodySemiBold" color="mutedForeground" marginTop="xs">
                Credits
              </Text>
            </Box>
          </Box>

          {/* Packs Section */}
          <Box marginBottom="xxl">
            <Text
              variant="subheader"
              fontSize={24}
              marginBottom="xl"
              textAlign={isDesktop ? "center" : "left"}
            >
              Top up your wallet
            </Text>

            {packsQuery.isPending ? (
              <Box paddingVertical="xl" alignItems="center">
                <ActivityIndicator color={c.primary} size="large" />
              </Box>
            ) : packsQuery.isError ? (
              <Box backgroundColor="destructive" padding="l" borderRadius="m" marginBottom="l">
                <Text color="destructiveForeground">Unable to load packs.</Text>
                <Button
                  label="Retry"
                  variant="outline"
                  onPress={() => packsQuery.refetch()}
                  marginTop="m"
                />
              </Box>
            ) : (
              <Box
                flexDirection={isDesktop ? "row" : "column"}
                flexWrap="wrap"
                gap="xxl"
                justifyContent="center"
                alignItems="center"
                width="100%"
              >
                {sortedPacks.map((pack, i) => {
                  const isPop = pack.ID === popId;
                  const rotation = isDesktop
                    ? isPop
                      ? "2deg"
                      : i % 2 === 0
                        ? "-1deg"
                        : "1deg"
                    : "0deg";

                  return (
                    <Box
                      key={pack.ID}
                      width={isDesktop ? 340 : "100%"}
                      maxWidth={400}
                      backgroundColor="card"
                      borderWidth={1}
                      borderColor={isPop ? "primary" : "border"}
                      borderRadius="m"
                      shadowColor="primary"
                      shadowOffset={{ width: 0, height: 8 }}
                      shadowOpacity={0.06}
                      shadowRadius={24}
                      elevation={4}
                      style={{
                        transform: [{ rotate: rotation }],
                        zIndex: isPop ? 10 : 1,
                      }}
                    >
                      <Box alignItems="center" height={32} paddingTop="m">
                        <View
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: 6,
                            backgroundColor: c.background,
                            borderWidth: 1,
                            borderColor: c.border,
                          }}
                        />
                      </Box>

                      {isPop && (
                        <Box
                          position="absolute"
                          top={30}
                          right={-12}
                          backgroundColor="primary"
                          paddingHorizontal="m"
                          paddingVertical="xs"
                          borderRadius="s"
                          shadowColor="primary"
                          shadowOffset={{ width: 0, height: 4 }}
                          shadowOpacity={0.3}
                          shadowRadius={8}
                          style={{ transform: [{ rotate: "8deg" }] }}
                        >
                          <Text
                            variant="captionBold"
                            color="primaryForeground"
                            textTransform="uppercase"
                            letterSpacing={1}
                          >
                            Popular
                          </Text>
                        </Box>
                      )}

                      <Box padding="xl">
                        <Text
                          variant="captionBold"
                          textAlign="center"
                          textTransform="uppercase"
                          letterSpacing={2}
                          color="mutedForeground"
                          marginBottom="l"
                        >
                          {pack.Name}
                        </Text>

                        <Box alignItems="center" marginBottom="s">
                          <Text variant="header" fontSize={56} lineHeight={64}>
                            {getCurrencySymbol(pack.Currency)}
                            {pack.Price}
                          </Text>
                        </Box>

                        <Text
                          variant="body"
                          color="mutedForeground"
                          textAlign="center"
                          fontSize={15}
                          lineHeight={22}
                          minHeight={44}
                          fontStyle="italic"
                          marginBottom="xl"
                        >
                          {`Get ${pack.Credits} credits to spend on premium features.`}
                        </Text>

                        <Box marginBottom="xl">
                          <Box height={1} backgroundColor="border" marginBottom="xl" />
                          <Box flexDirection="row" alignItems="center" justifyContent="center">
                            <Text variant="bodyBold" fontSize={18} color="foreground">
                              +{pack.Credits} Credits
                            </Text>
                          </Box>
                        </Box>

                        <Button
                          label="Acquire"
                          variant={isPop ? "primary" : "outline"}
                          disabled={purchasingPackId !== null}
                          isLoading={purchasingPackId === pack.ID}
                          onPress={() => handlePurchase(pack)}
                          block
                        />
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            )}
          </Box>

          {/* Transactions Section */}
          <Box marginTop="xxl" maxWidth={800} alignSelf="center" width="100%">
            <Text variant="subheader" fontSize={24} marginBottom="l">
              Recent Activity
            </Text>
            {creditsQuery.isPending ? (
              <ActivityIndicator color={c.primary} />
            ) : creditsQuery.data?.transactions?.length === 0 ? (
              <Box padding="xl" alignItems="center" backgroundColor="card" borderRadius="m">
                <Text variant="body" color="mutedForeground">
                  No transactions yet.
                </Text>
              </Box>
            ) : (
              <Box>
                {creditsQuery.data?.transactions.map((tx) => (
                  <Box
                    key={tx.ID}
                    flexDirection="row"
                    justifyContent="space-between"
                    alignItems="center"
                    padding="m"
                    borderBottomWidth={1}
                    borderBottomColor="border"
                  >
                    <Box flexDirection="row" alignItems="center" gap="m">
                      <Box
                        width={40}
                        height={40}
                        borderRadius="full"
                        backgroundColor={tx.Delta > 0 ? "primary" : "muted"}
                        alignItems="center"
                        justifyContent="center"
                      >
                        <MaterialIcons
                          name={tx.Delta > 0 ? "add" : "remove"}
                          size={20}
                          color={tx.Delta > 0 ? c.primaryForeground : c.mutedForeground}
                        />
                      </Box>
                      <Box>
                        <Text variant="bodyBold" textTransform="capitalize">
                          {tx.Kind}
                        </Text>
                        <Text variant="caption" color="mutedForeground">
                          {new Date(tx.CreatedAt).toLocaleDateString()} &middot;{" "}
                          {tx.Ref || "system"}
                        </Text>
                      </Box>
                    </Box>
                    <Text variant="bodyBold" color={tx.Delta > 0 ? "primary" : "foreground"}>
                      {tx.Delta > 0 ? "+" : ""}
                      {tx.Delta}
                    </Text>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        </Box>
      </ScrollView>
    </SafeAreaView>
  );
}
