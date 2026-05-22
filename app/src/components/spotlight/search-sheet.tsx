import React, { useRef, useEffect } from "react";
import { View, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { BottomSheetModal, BottomSheetScrollView, BottomSheetBackdrop } from "@gorhom/bottom-sheet";
import { useTheme } from "@shopify/restyle";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Theme } from "@/theme";
import { Product } from "@/types/chat";
import { MaterialIcons } from "@expo/vector-icons";
import { ProductCard } from "@/components/ui/card";

interface SearchSheetProps {
  visible: boolean;
  products: Product[];
  loading: boolean;
  type: "product_list" | "deep_search";
  stage: "pick" | "attribute" | "similar";
  round: number;
  onSelectProduct: (productId: number) => void;
  onSelectSkip: () => void;
  onSelectAttribute: (attr: string) => void;
  onClose: () => void;
}

export function SearchSheet({
  visible,
  products,
  loading,
  type,
  stage,
  round,
  onSelectProduct,
  onSelectSkip,
  onSelectAttribute,
  onClose,
}: SearchSheetProps) {
  const theme = useTheme<Theme>();
  const bottomSheetRef = useRef<BottomSheetModal>(null);

  useEffect(() => {
    if (visible) {
      bottomSheetRef.current?.present();
    } else {
      bottomSheetRef.current?.dismiss();
    }
  }, [visible]);

  const getImageUri = (item: Product): string | null => {
    if (!item.images) return null;
    try {
      const parsed = typeof item.images === "string" ? JSON.parse(item.images) : item.images;
      const first = Array.isArray(parsed) ? parsed[0] : parsed;
      if (typeof first === "string") return first;
    } catch {
      if (typeof item.images === "string") return item.images;
    }
    return null;
  };

  let title = "Pick a product";
  let subtitle = "Select one you like, or Skip to see different options";

  if (type === "product_list") {
    title = "Search Results";
    subtitle = "Tap any product to view details";
  } else if (stage === "attribute") {
    title = "What do you like?";
    subtitle = "Tell me what to match for similar items";
  } else if (stage === "similar") {
    title = "Similar Items";
    subtitle = "Tap any product to view details";
  }

  const attributes = ["Color", "Fabric", "Fit", "Something else"];

  return (
    <BottomSheetModal
      ref={bottomSheetRef}
      index={0}
      snapPoints={["90%"]}
      enablePanDownToClose
      onDismiss={onClose}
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
          <TouchableOpacity onPress={() => bottomSheetRef.current?.dismiss()}>
            <MaterialIcons name="close" size={24} color={theme.colors.mutedForeground} />
          </TouchableOpacity>
        </Box>

        <Box paddingHorizontal="l" marginBottom="m" gap="xs">
          {type === "deep_search" && stage !== "similar" && (
            <Box flexDirection="row" gap="xs" marginBottom="xs">
              {[1, 2, 3].map((step) => {
                const stepRound = stage === "attribute" ? round : round;
                const filled = step < stepRound || (step === stepRound && stage === "attribute");
                const active = step === stepRound;
                return (
                  <Box
                    key={step}
                    height={4}
                    flex={1}
                    borderRadius="full"
                    backgroundColor={filled ? "primary" : active ? "primary" : "border"}
                    style={{ opacity: filled ? 1 : active ? 0.5 : 0.25 }}
                  />
                );
              })}
            </Box>
          )}
          <Text variant="caption" color="mutedForeground">
            {subtitle}
          </Text>
        </Box>

        {loading ? (
          <Box flex={1} alignItems="center" justifyContent="center" paddingVertical="xl">
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text variant="caption" color="mutedForeground" marginTop="m">
              Working on it...
            </Text>
          </Box>
        ) : stage === "attribute" ? (
          <Box paddingHorizontal="l" paddingBottom="xl">
            {attributes.map((attr) => (
              <TouchableOpacity
                key={attr}
                onPress={() => onSelectAttribute(attr)}
                style={styles.attributeButton}
              >
                <Box
                  backgroundColor="card"
                  padding="m"
                  borderRadius="m"
                  marginBottom="s"
                  flexDirection="row"
                  alignItems="center"
                  justifyContent="space-between"
                >
                  <Text variant="bodyMedium">{attr}</Text>
                  <MaterialIcons
                    name="chevron-right"
                    size={20}
                    color={theme.colors.mutedForeground}
                  />
                </Box>
              </TouchableOpacity>
            ))}
          </Box>
        ) : products.length === 0 ? (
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
              contentContainerStyle={styles.scrollContent}
            >
              <View style={[styles.grid, { justifyContent: "space-between" }]}>
                {products.map((item) => (
                  <View
                    key={item.id}
                    style={{ width: "48%", marginBottom: 16, opacity: loading ? 0.5 : 1 }}
                  >
                    <ProductCard
                      id={item.id.toString()}
                      image={getImageUri(item)}
                      title={item.title}
                      price={item.price}
                      currency={item.currency}
                      onPress={() => onSelectProduct(item.id)}
                    />
                  </View>
                ))}
              </View>
            </BottomSheetScrollView>
            {type === "deep_search" && stage === "pick" && (
              <Box
                padding="m"
                backgroundColor="background"
                borderTopWidth={1}
                borderTopColor="border"
                style={styles.footer}
              >
                <Button
                  label="Skip"
                  variant="outline"
                  onPress={onSelectSkip}
                  disabled={loading}
                  block
                />
              </Box>
            )}
          </>
        )}
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  attributeButton: {
    width: "100%",
  },
  footer: {
    paddingBottom: 40,
  },
});
