import React, { useRef, useEffect } from "react";
import { View, TouchableOpacity, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheetModal, BottomSheetScrollView, BottomSheetBackdrop } from "@gorhom/bottom-sheet";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { Box, Text } from "@/components/ui/primitives";
import { ProductCard } from "@/components/ui/card";
import { Theme } from "@/theme";
import { router } from "expo-router";
import { getImageUri } from "@/utils/image";
import { widgetRegistry, WidgetContext } from "./registry";
import { Artifact } from "./artifact";
import { useLayout } from "@/hooks/use-layout";

function SearchSheetModal({ ctx }: { ctx: WidgetContext }) {
  const theme = useTheme<Theme>();
  const { isDesktop, width: windowWidth } = useLayout();
  const insets = useSafeAreaInsets();
  const sheetRef = useRef<BottomSheetModal>(null);

  useEffect(() => {
    if (ctx.isActive) {
      sheetRef.current?.present();
    } else {
      sheetRef.current?.dismiss();
    }
  }, [ctx.isActive]);

  const block = ctx.block as Extract<typeof ctx.block, { type: "product_list" }>;
  const products = block.products || [];

  const selectProduct = (productId: string) => {
    ctx.onClose();
    router.push(`/product/${productId}`);
  };

  const title = "Search Results";
  const subtitle = "Tap any product to view details";
  const isHighlighted = (id: string | number) => ctx.highlightId === String(id);

  return (
    <BottomSheetModal
      ref={sheetRef}
      index={0}
      enableDynamicSizing={false}
      snapPoints={["90%"]}
      enablePanDownToClose
      detached={isDesktop}
      bottomInset={isDesktop ? 60 : 0}
      style={isDesktop ? { marginHorizontal: Math.max(0, (windowWidth - 600) / 2) } : undefined}
      onDismiss={ctx.onClose}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.5} />
      )}
      backgroundStyle={{ backgroundColor: theme.colors.background }}
      handleIndicatorStyle={{ backgroundColor: theme.colors.muted }}
    >
      <View style={{ flex: 1 }}>
        <Box
          flexDirection="row"
          alignItems="center"
          justifyContent="space-between"
          paddingHorizontal="l"
          paddingTop="m"
          marginBottom="s"
        >
          <Box flexDirection="row" alignItems="center" gap="s">
            <Box
              backgroundColor="primary"
              width={28}
              height={28}
              borderRadius="m"
              alignItems="center"
              justifyContent="center"
            >
              <MaterialIcons name="auto-awesome" size={14} color={theme.colors.primaryForeground} />
            </Box>
            <Text variant="bodyBold">{title}</Text>
          </Box>
          <TouchableOpacity
            onPress={() => {
              sheetRef.current?.dismiss();
              ctx.onClose();
            }}
          >
            <MaterialIcons name="close" size={24} color={theme.colors.mutedForeground} />
          </TouchableOpacity>
        </Box>

        <Box paddingHorizontal="l" marginBottom="m" gap="xs">
          <Text variant="caption" color="mutedForeground">
            {subtitle}
          </Text>
        </Box>

        {products.length === 0 ? (
          <Box flex={1} alignItems="center" justifyContent="center" paddingVertical="xl">
            <MaterialIcons name="search-off" size={48} color={theme.colors.mutedForeground} />
            <Text variant="bodyBold" marginTop="m">
              No results found
            </Text>
            <Text variant="caption" color="mutedForeground" marginTop="s" textAlign="center">
              Try different keywords
            </Text>
          </Box>
        ) : (
          <>
            <BottomSheetScrollView
              style={styles.scrollContainer}
              contentContainerStyle={[styles.scrollContent, { paddingBottom: 40 + insets.bottom }]}
            >
              <View style={[styles.grid, { justifyContent: "space-between" }]}>
                {products.map((item) => {
                  const hl = isHighlighted(item.id);
                  return (
                    <View key={item.id} style={{ width: "48%", marginBottom: 16 }}>
                      <ProductCard
                        id={item.id.toString()}
                        image={getImageUri(item)}
                        title={item.title}
                        brand={item.brand}
                        price={item.price}
                        currency={item.currency}
                        onPress={() => selectProduct(String(item.id))}
                        overlay={
                          hl ? (
                            <Box
                              position="absolute"
                              backgroundColor="primary"
                              borderRadius="s"
                              paddingHorizontal="s"
                              paddingVertical="xs"
                              style={{ top: 8, left: 8 }}
                            >
                              <Text
                                variant="captionSemiBold"
                                color="primaryForeground"
                                fontSize={11}
                              >
                                Suggested
                              </Text>
                            </Box>
                          ) : undefined
                        }
                        style={
                          hl
                            ? {
                                borderWidth: 2,
                                borderColor: theme.colors.primary,
                                borderRadius: 8,
                              }
                            : undefined
                        }
                      />
                    </View>
                  );
                })}
              </View>
            </BottomSheetScrollView>
          </>
        )}
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  scrollContainer: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 40 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
});

widgetRegistry.register({
  type: "product_list",
  renderBubble: (ctx) => {
    const block = ctx.block as Extract<typeof ctx.block, { type: "product_list" }>;
    return (
      <Artifact
        onOpen={() => ctx.onOpen(ctx.message.id)}
        title="Search Results"
        icon="shopping-bag"
        products={block.products}
      />
    );
  },
  renderModal: (ctx) => <SearchSheetModal ctx={ctx} />,
});
