import React, {
  createContext,
  useContext,
  useState,
  ReactNode,
  useRef,
  useCallback,
  useEffect,
} from "react";
import { TouchableOpacity, Dimensions } from "react-native";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import AccessDeniedSvg from "@/assets/svg/undraw_winter-magic_r5xp.svg";
import {
  BottomSheetModal,
  BottomSheetView,
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLayout } from "@/hooks/use-layout";
import { useAuth } from "@/ctx/auth";
import { useIAP, Purchase } from "../libs/iap";
import { toast } from "@/libs/toast";
import http from "@/libs/http";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { useQuery } from "@tanstack/react-query";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { MaterialIcons } from "@expo/vector-icons";
import { paywallEmitter, PaywallOptions } from "@/utils/paywall";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

interface PaywallContextType {
  show: (options?: PaywallOptions) => void;
  hide: () => void;
}

const PaywallContext = createContext<PaywallContextType | undefined>(undefined);

type BackendPlan = {
  ID: number;
  Name: string;
  AppleID: string | null;
  GoogleID: string | null;
  Price: number;
  Currency: string;
  Interval: string;
  Description: string;
};

export const PaywallProvider = ({ children }: { children: ReactNode }) => {
  const [options, setOptions] = useState<PaywallOptions>({});
  const [purchasingPlanId, setPurchasingPlanId] = useState<number | null>(null);
  const [viewState, setViewState] = useState<"plans" | "success">("plans");

  const bottomSheetRef = useRef<BottomSheetModal>(null);
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const { isDesktop, width: windowWidth } = useLayout();
  const { status } = useAuth();

  const {
    data: plans,
    isLoading: plansLoading,
    isError,
  } = useQuery<BackendPlan[]>({
    queryKey: ["/plans"],
    enabled: status === "authenticated",
  });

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
        setViewState("success");
        setPurchasingPlanId(null);
      } catch (err) {
        console.error(err);
        toast.error("Failed to verify purchase.");
      }
    },
  });

  const show = useCallback(
    (opts?: PaywallOptions) => {
      if (opts) setOptions(opts);
      setViewState("plans");
      bottomSheetRef.current?.present();

      if (plans) {
        const skus = plans
          .map((p) => (Platform.OS === "ios" ? p.AppleID : p.GoogleID))
          .filter(Boolean) as string[];
        if (skus.length > 0) {
          fetchProducts({ skus });
        }
      }
    },
    [plans, fetchProducts],
  );

  const hide = useCallback(() => {
    bottomSheetRef.current?.dismiss();
  }, []);

  useEffect(() => {
    return paywallEmitter.subscribe((opts) => show(opts));
  }, [show]);

  const handleUpgrade = async (plan: BackendPlan) => {
    try {
      const sku = Platform.OS === "ios" ? plan.AppleID : plan.GoogleID;
      if (!sku) {
        toast.error("Plan not available on this platform");
        return;
      }

      setPurchasingPlanId(plan.ID);

      await requestPurchase({
        request: {
          apple: { sku },
          google: { skus: [sku] },
        },
        type: "subs",
      });
    } catch (err) {
      console.error(err);
      toast.error("Could not start purchase");
      setPurchasingPlanId(null);
    }
  };

  const title = options.title ?? "Premium Feature";
  const description =
    options.description ??
    "This feature is exclusively available on premium plans. Upgrade to get access.";

  return (
    <PaywallContext.Provider value={{ show, hide }}>
      {children}
      <BottomSheetModal
        ref={bottomSheetRef}
        index={0}
        enableDynamicSizing
        enablePanDownToClose
        detached={isDesktop}
        bottomInset={isDesktop ? 60 : 0}
        style={isDesktop ? { marginHorizontal: Math.max(0, (windowWidth - 600) / 2) } : undefined}
        backdropComponent={(props) => (
          <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />
        )}
        backgroundStyle={{ backgroundColor: theme.colors.card }}
        handleIndicatorStyle={{ backgroundColor: theme.colors.muted }}
      >
        <BottomSheetView>
          {viewState === "success" ? (
            <Animated.View
              entering={FadeIn.duration(400)}
              style={{
                alignItems: "center",
                width: "100%",
                paddingHorizontal: 24,
                paddingTop: 16,
                paddingBottom: Math.max(insets.bottom + 16, 32),
              }}
            >
              <Animated.View entering={ZoomIn.delay(200).springify()}>
                <Box
                  width={64}
                  height={64}
                  borderRadius="full"
                  backgroundColor="primary"
                  alignItems="center"
                  justifyContent="center"
                  marginBottom="l"
                >
                  <MaterialIcons name="check" size={32} color={theme.colors.primaryForeground} />
                </Box>
              </Animated.View>

              <Text variant="header" fontSize={28} textAlign="center" marginBottom="s">
                You&apos;re in.
              </Text>

              <Text variant="body" textAlign="center" color="mutedForeground" marginBottom="xl">
                Your personal stylist is ready. Let&apos;s create some incredible looks together.
              </Text>

              <Box width="100%">
                <Button label="Continue" onPress={hide} block />
              </Box>
            </Animated.View>
          ) : (
            <Box
              paddingHorizontal="xl"
              paddingTop="l"
              paddingBottom="xl"
              alignItems="center"
              style={{ paddingBottom: Math.max(insets.bottom + 16, 32) }}
            >
              <Box marginBottom="l" alignItems="center">
                <AccessDeniedSvg width={SCREEN_WIDTH * 0.5} height={140} />
              </Box>

              <Text variant="subheader" textAlign="center" marginBottom="m">
                {title}
              </Text>

              <Text variant="body" textAlign="center" color="mutedForeground" marginBottom="xl">
                {description}
              </Text>

              <Box width="100%" gap="m">
                {Platform.OS === "web" ? (
                  <Box
                    padding="l"
                    alignItems="center"
                    backgroundColor="card"
                    borderRadius="m"
                    borderWidth={1}
                    borderColor="muted"
                  >
                    <Text variant="bodySemiBold" textAlign="center" marginBottom="s">
                      In-App Purchases are Mobile Only
                    </Text>
                    <Text variant="caption" textAlign="center" color="mutedForeground">
                      Upgrades are only available on the Tokio mobile app.
                    </Text>
                  </Box>
                ) : isError ? (
                  <Box padding="m" alignItems="center">
                    <Text variant="bodySemiBold" color="destructive" textAlign="center">
                      Couldn&apos;t load subscription plans
                    </Text>
                    <Text
                      variant="caption"
                      color="mutedForeground"
                      textAlign="center"
                      marginTop="xs"
                    >
                      Please check your connection and try again.
                    </Text>
                  </Box>
                ) : plansLoading ? (
                  <Box padding="m" alignItems="center">
                    <Text variant="body">Loading plans...</Text>
                  </Box>
                ) : (
                  <BottomSheetScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginHorizontal: -24 }}
                    contentContainerStyle={{ paddingHorizontal: 24, gap: 16 }}
                  >
                    {plans
                      ?.filter((plan) => (Platform.OS === "ios" ? plan.AppleID : plan.GoogleID))
                      .map((plan) => (
                        <TouchableOpacity
                          key={plan.ID}
                          onPress={() => handleUpgrade(plan)}
                          activeOpacity={0.8}
                        >
                          <Box
                            width={260}
                            padding="l"
                            backgroundColor="card"
                            borderRadius="l"
                            borderWidth={2}
                            borderColor="primary"
                            style={{
                              shadowColor: theme.colors.primary,
                              shadowOffset: { width: 0, height: 4 },
                              shadowOpacity: 0.15,
                              shadowRadius: 12,
                              elevation: 4,
                            }}
                          >
                            <Text variant="bodyBold" fontSize={22} marginBottom="xs">
                              {plan.Name}
                            </Text>
                            <Box flexDirection="row" alignItems="baseline" marginBottom="m">
                              <Text variant="header" fontSize={28}>
                                {plan.Currency} {plan.Price}
                              </Text>
                              <Text variant="bodySemiBold" color="mutedForeground">
                                /{plan.Interval}
                              </Text>
                            </Box>

                            <Text
                              variant="body"
                              color="mutedForeground"
                              marginBottom="xl"
                              numberOfLines={3}
                              style={{ minHeight: 66 }}
                            >
                              {plan.Description ||
                                "Unlock premium features and get the best experience possible."}
                            </Text>

                            <Box
                              backgroundColor="primary"
                              paddingVertical="m"
                              borderRadius="m"
                              alignItems="center"
                            >
                              <Text variant="bodyBold" color="primaryForeground">
                                Choose {plan.Name}
                              </Text>
                            </Box>
                          </Box>
                        </TouchableOpacity>
                      ))}
                  </BottomSheetScrollView>
                )}

                <TouchableOpacity onPress={hide} activeOpacity={0.7}>
                  <Box paddingVertical="m" alignItems="center">
                    <Text variant="captionSemiBold" color="mutedForeground">
                      Maybe Later
                    </Text>
                  </Box>
                </TouchableOpacity>
              </Box>
            </Box>
          )}
        </BottomSheetView>
      </BottomSheetModal>
    </PaywallContext.Provider>
  );
};

export const usePaywall = () => {
  const context = useContext(PaywallContext);
  if (context === undefined) {
    throw new Error("usePaywall must be used within a PaywallProvider");
  }
  return context;
};
