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
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { MaterialIcons } from "@expo/vector-icons";
import { paywallEmitter, PaywallOptions } from "@/utils/paywall";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

interface PaywallContextType {
  show: (options?: PaywallOptions) => void;
  hide: () => void;
}

const PaywallContext = createContext<PaywallContextType | undefined>(undefined);

import { Pack } from "@/types/api";

export const PaywallProvider = ({ children }: { children: ReactNode }) => {
  const [options, setOptions] = useState<PaywallOptions>({});
  const [purchasingPackId, setPurchasingPackId] = useState<number | null>(null);
  const [viewState, setViewState] = useState<"packs" | "success">("packs");
  const queryClient = useQueryClient();

  const bottomSheetRef = useRef<BottomSheetModal>(null);
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const { isDesktop, width: windowWidth } = useLayout();
  const { status } = useAuth();

  const {
    data: packs,
    isLoading: packsLoading,
    isError,
  } = useQuery<Pack[]>({
    queryKey: ["/credits/packs"],
    enabled: status === "authenticated",
  });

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
        setViewState("success");
        setPurchasingPackId(null);
        queryClient.invalidateQueries({ queryKey: ["/credits"] });
      } catch (err) {
        console.error(err);
        toast.error("Failed to verify purchase.");
      }
    },
  });

  const show = useCallback(
    (opts?: PaywallOptions) => {
      if (opts) setOptions(opts);
      setViewState("packs");
      bottomSheetRef.current?.present();

      if (packs) {
        const skus = packs
          .map((p) => (Platform.OS === "ios" ? p.AppleID : p.GoogleID))
          .filter(Boolean) as string[];
        if (skus.length > 0) {
          fetchProducts({ skus });
        }
      }
    },
    [packs, fetchProducts],
  );

  const hide = useCallback(() => {
    bottomSheetRef.current?.dismiss();
  }, []);

  useEffect(() => {
    return paywallEmitter.subscribe((opts) => show(opts));
  }, [show]);

  const handleUpgrade = async (pack: Pack) => {
    try {
      const sku = Platform.OS === "ios" ? pack.AppleID : pack.GoogleID;
      if (!sku) {
        toast.error("Pack not available on this platform");
        return;
      }

      setPurchasingPackId(pack.ID);

      await requestPurchase({
        request: {
          apple: { sku },
          google: { skus: [sku] },
        },
        type: "in-app",
      });
    } catch (err) {
      console.error(err);
      toast.error("Could not start purchase");
      setPurchasingPackId(null);
    }
  };

  const title = options.title ?? "Premium Feature";
  const description =
    options.description ?? "This feature costs credits. Top up your wallet to continue.";

  return (
    <PaywallContext.Provider value={{ show, hide }}>
      {children}
      <BottomSheetModal
        ref={bottomSheetRef}
        index={0}
        enableDynamicSizing={false}
        snapPoints={["75%"]}
        enablePanDownToClose
        // Let the horizontal pack carousel scroll without the sheet's content
        // pan hijacking the drag: only activate the pan on vertical movement,
        // and fail it once a drag goes clearly horizontal. See @gorhom docs
        // "Gesture Configuration" + issue #1432.
        activeOffsetY={[-20, 20]}
        failOffsetX={[-10, 10]}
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
                      Upgrades are only available on the tokio mobile app.
                    </Text>
                  </Box>
                ) : isError ? (
                  <Box padding="m" alignItems="center">
                    <Text variant="bodySemiBold" color="destructive" textAlign="center">
                      Couldn&apos;t load credit packs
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
                ) : packsLoading ? (
                  <Box padding="m" alignItems="center">
                    <Text variant="body">Loading packs...</Text>
                  </Box>
                ) : (
                  <BottomSheetScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginHorizontal: -24 }}
                    contentContainerStyle={{ paddingHorizontal: 24, gap: 16 }}
                  >
                    {packs
                      ?.filter((pack) => (Platform.OS === "ios" ? pack.AppleID : pack.GoogleID))
                      .map((pack) => {
                        const cleanName = pack.Name.replace(/\s*\[.*?\]\s*/g, "").trim();
                        return (
                          <TouchableOpacity
                            key={pack.ID}
                            onPress={() => handleUpgrade(pack)}
                            activeOpacity={0.8}
                          >
                            <Box
                              width={200}
                              padding="m"
                              backgroundColor="card"
                              borderRadius="l"
                              borderWidth={1}
                              borderColor="border"
                              style={{
                                shadowColor: theme.colors.shadow,
                                shadowOffset: { width: 0, height: 2 },
                                shadowOpacity: 0.08,
                                shadowRadius: 8,
                                elevation: 2,
                              }}
                            >
                              <Box
                                alignSelf="flex-start"
                                backgroundColor="accent"
                                borderRadius="full"
                                paddingHorizontal="s"
                                paddingVertical="xs"
                                marginBottom="m"
                              >
                                <Text variant="captionSemiBold" color="accentForeground">
                                  {pack.Credits} credits
                                </Text>
                              </Box>

                              <Text variant="bodyBold" fontSize={18} marginBottom="xs">
                                {cleanName}
                              </Text>

                              <Box flexDirection="row" alignItems="baseline" marginBottom="m">
                                <Text variant="header" fontSize={24}>
                                  {pack.Currency} {pack.Price.toFixed(2)}
                                </Text>
                              </Box>

                              <Box
                                backgroundColor="primary"
                                paddingVertical="s"
                                borderRadius="m"
                                alignItems="center"
                              >
                                <Text variant="captionSemiBold" color="primaryForeground">
                                  Buy
                                </Text>
                              </Box>
                            </Box>
                          </TouchableOpacity>
                        );
                      })}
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
