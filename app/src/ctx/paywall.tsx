import React, { createContext, useContext, useState, ReactNode, useRef, useCallback } from "react";
import { TouchableOpacity, Dimensions } from "react-native";
import { router } from "expo-router";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import AccessDeniedSvg from "@/assets/svg/undraw_winter-magic_r5xp.svg";
import { BottomSheetModal, BottomSheetView, BottomSheetBackdrop } from "@gorhom/bottom-sheet";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MSG } from "@/utils/const";
import { useLayout } from "@/hooks/use-layout";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

interface PaywallOptions {
  title?: string;
  description?: string;
}

interface PaywallContextType {
  show: (options?: PaywallOptions) => void;
  hide: () => void;
}

const PaywallContext = createContext<PaywallContextType | undefined>(undefined);

export const PaywallProvider = ({ children }: { children: ReactNode }) => {
  const [options, setOptions] = useState<PaywallOptions>({});
  const bottomSheetRef = useRef<BottomSheetModal>(null);
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const { isDesktop, width: windowWidth } = useLayout();

  const show = useCallback((opts?: PaywallOptions) => {
    if (opts) setOptions(opts);
    bottomSheetRef.current?.present();
  }, []);

  const hide = useCallback(() => {
    bottomSheetRef.current?.dismiss();
  }, []);

  const handleUpgrade = () => {
    hide();
    router.push("/(app)/profile");
  };

  const title = options.title || MSG.PAYWALL.DEFAULT.title;
  const description = options.description || MSG.PAYWALL.DEFAULT.description;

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

            <Box width="100%" gap="s">
              <Button label="Upgrade to Pro" onPress={handleUpgrade} block />

              <TouchableOpacity onPress={hide} activeOpacity={0.7}>
                <Box paddingVertical="m" alignItems="center">
                  <Text variant="captionSemiBold" color="mutedForeground">
                    Maybe Later
                  </Text>
                </Box>
              </TouchableOpacity>
            </Box>
          </Box>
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
