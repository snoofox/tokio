import React, { useState } from "react";
import { ScrollView, View, ActivityIndicator, Platform, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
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
import { Plan, UserPlanResponse, AnyError } from "@/types/api";

export default function PlansScreen() {
  const theme = useTheme<Theme>();
  const c = theme.colors;
  const [purchasingPlanId, setPurchasingPlanId] = useState<number | null>(null);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const plansQuery = useQuery<Plan[], AnyError>({ queryKey: ["/plans"] });
  const meQuery = useQuery<UserPlanResponse, AnyError>({ queryKey: ["/auth/me/plan"] });

  const { requestPurchase, finishTransaction, fetchProducts } = useIAP({
    onPurchaseSuccess: async (purchase: Purchase) => {
      try {
        if (!purchasingPlanId) throw new Error("No plan ID selected during purchase");

        await http.post("/plans/verify", {
          platform: Platform.OS,
          transaction_id: purchase.transactionId || "",
          plan_id: purchasingPlanId,
          purchase_token: purchase.purchaseToken,
          package_name: Constants.expoConfig?.android?.package || "com.tokio.app",
        });

        await finishTransaction({ purchase, isConsumable: false });
        setPurchasingPlanId(null);
        toast.success("Successfully upgraded plan!");
        plansQuery.refetch();
        meQuery.refetch();
      } catch (err) {
        console.error(err);
        toast.error("Failed to verify purchase.");
      }
    },
  });

  const handleUpgrade = async (plan: Plan) => {
    try {
      const sku = Platform.OS === "ios" ? plan.AppleID : plan.GoogleID;
      if (!sku) {
        toast.error("Plan not available on this platform");
        return;
      }

      setPurchasingPlanId(plan.ID);
      await fetchProducts({ skus: [sku] });
      await requestPurchase({
        request: { apple: { sku }, google: { skus: [sku] } },
        type: "subs",
      });
    } catch (err) {
      console.error(err);
      toast.error("Could not start purchase");
      setPurchasingPlanId(null);
    }
  };

  const sorted = plansQuery.data ? [...plansQuery.data].sort((a, b) => a.Price - b.Price) : [];
  const popId = sorted.length >= 2 ? sorted[Math.min(1, sorted.length - 1)].ID : null;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: c.background }}
      edges={["bottom", "left", "right"]}
    >
      <ScreenHeader showBackButton title="" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        <Box width="100%" maxWidth={1200} alignSelf="center" paddingHorizontal="xl">
          <Box marginBottom="xxl" alignItems="center" paddingTop="xl">
            <Text
              variant="captionBold"
              color="mutedForeground"
              textTransform="uppercase"
              letterSpacing={3}
              marginBottom="l"
            >
              Membership
            </Text>

            <Text
              variant="header"
              fontSize={isDesktop ? 56 : 42}
              lineHeight={isDesktop ? 64 : 48}
              marginBottom="m"
              textAlign="center"
            >
              Choose your plan.
            </Text>
            <Text
              variant="body"
              color="mutedForeground"
              fontSize={isDesktop ? 18 : 16}
              lineHeight={isDesktop ? 28 : 24}
              textAlign="center"
              maxWidth={480}
            >
              Access the tools to curate, coordinate, and redefine your style. Select a tier to
              begin.
            </Text>
          </Box>

          {plansQuery.isPending || meQuery.isPending ? (
            <Box flex={1} justifyContent="center" alignItems="center" paddingVertical="xxl">
              <ActivityIndicator color={c.primary} size="large" />
            </Box>
          ) : plansQuery.isError || meQuery.isError ? (
            <Box backgroundColor="destructive" padding="l" borderRadius="m" marginBottom="l">
              <Text color="destructiveForeground">
                Unable to load plans. Please check your connection.
              </Text>
              <Button
                label="Retry"
                variant="outline"
                onPress={() => {
                  plansQuery.refetch();
                  meQuery.refetch();
                }}
                marginTop="m"
              />
            </Box>
          ) : (
            <Box>
              {meQuery.data?.subscription && (
                <Box
                  borderRadius="m"
                  backgroundColor="card"
                  borderWidth={1}
                  borderColor="border"
                  style={{ borderStyle: "dashed" }}
                  padding="xl"
                  marginBottom="xxl"
                  flexDirection={isDesktop ? "row" : "column"}
                  alignItems={isDesktop ? "center" : "flex-start"}
                  justifyContent="space-between"
                  alignSelf="center"
                  width="100%"
                  maxWidth={800}
                >
                  <Box>
                    <Text
                      variant="captionBold"
                      color="mutedForeground"
                      textTransform="uppercase"
                      letterSpacing={2}
                      marginBottom="xs"
                    >
                      Current Order
                    </Text>
                    <Text variant="subheader" fontSize={20} color="foreground">
                      {meQuery.data.subscription.Plan.Name}
                    </Text>
                  </Box>
                  {!meQuery.data.subscription.Plan.IsDefault && (
                    <Box
                      alignItems={isDesktop ? "flex-end" : "flex-start"}
                      marginTop={isDesktop ? "none" : "m"}
                    >
                      <Text variant="bodyBold" color="foreground" fontSize={18}>
                        {getCurrencySymbol(meQuery.data.subscription.Plan.Currency)}
                        {meQuery.data.subscription.Plan.Price} /{" "}
                        {meQuery.data.subscription.Plan.Interval}
                      </Text>
                      {meQuery.data.subscription.CurrentPeriodEnd && (
                        <Text variant="caption" color="mutedForeground" marginTop="xs">
                          Renews on{" "}
                          {new Date(
                            meQuery.data.subscription.CurrentPeriodEnd,
                          ).toLocaleDateString()}
                        </Text>
                      )}
                    </Box>
                  )}
                </Box>
              )}

              <Box
                flexDirection={isDesktop ? "row" : "column"}
                flexWrap="wrap"
                gap="xxl"
                justifyContent="center"
                alignItems="center"
                width="100%"
              >
                {sorted.map((plan, i) => {
                  const currentPlanId = meQuery.data?.subscription?.PlanID;
                  const isCurrent = currentPlanId === plan.ID || (!currentPlanId && plan.IsDefault);
                  const isPro = !plan.IsDefault;
                  const isPop = plan.ID === popId && isPro;
                  const features =
                    plan.Limits?.filter((l) => l.IsEnabled && l.Limit > 0).map(
                      (l) => `${l.Limit} ${l.Feature.Name}`,
                    ) || [];
                  const rotation = isDesktop
                    ? isPop
                      ? "2deg"
                      : i % 2 === 0
                        ? "-1deg"
                        : "1deg"
                    : "0deg";

                  return (
                    <Box
                      key={plan.ID}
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
                      {/* The Hang Tag Top */}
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
                            Stylist&apos;s Pick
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
                          {plan.Name}
                        </Text>

                        <Box alignItems="center" marginBottom="s">
                          <Text variant="header" fontSize={56} lineHeight={64}>
                            {plan.IsDefault
                              ? "Free"
                              : `${getCurrencySymbol(plan.Currency)}${plan.Price}`}
                          </Text>
                          {!plan.IsDefault && (
                            <Text
                              variant="bodyMedium"
                              color="mutedForeground"
                              textTransform="uppercase"
                              letterSpacing={1}
                              marginTop="xs"
                            >
                              Per {plan.Interval}
                            </Text>
                          )}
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
                          {plan.Description || "Curated essentials for your wardrobe."}
                        </Text>

                        {features.length > 0 && (
                          <Box marginBottom="xl">
                            <Box height={1} backgroundColor="border" marginBottom="xl" />
                            <Text
                              variant="captionBold"
                              color="mutedForeground"
                              textTransform="uppercase"
                              letterSpacing={1}
                              marginBottom="m"
                            >
                              What&apos;s Included
                            </Text>
                            <Box>
                              {features.map((feat, j) => (
                                <Box
                                  key={j}
                                  flexDirection="row"
                                  alignItems="center"
                                  paddingVertical="m"
                                  borderBottomWidth={1}
                                  borderBottomColor="border"
                                >
                                  <Text variant="body" color="foreground" fontSize={14} flex={1}>
                                    {feat}
                                  </Text>
                                </Box>
                              ))}
                            </Box>
                          </Box>
                        )}

                        <Box marginTop={features.length > 0 ? "none" : "xl"}>
                          <Button
                            label={isCurrent ? "Current Plan" : isPro ? "Acquire" : "Begin"}
                            variant={isCurrent ? "secondary" : isPro ? "primary" : "outline"}
                            disabled={isCurrent || purchasingPlanId !== null}
                            isLoading={purchasingPlanId === plan.ID}
                            onPress={() => handleUpgrade(plan)}
                            block
                          />
                        </Box>
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          )}
        </Box>
      </ScrollView>
    </SafeAreaView>
  );
}
