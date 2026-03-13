import React from "react";
import {
  View,
  TouchableOpacity,
  Image,
  StyleSheet,
  Modal,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from "react-native-reanimated";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Product } from "@/types/chat";
import { IMAGE_CDN } from "@/utils/cfg";
import { MaterialIcons } from "@expo/vector-icons";

interface SearchSheetProps {
  visible: boolean;
  products: Product[];
  loading: boolean;
  stage: "initial" | "attribute" | "similar";
  round: number;
  onSelectProduct: (productId: number) => void;
  onSelectSkip: () => void;
  onSelectAttribute: (attr: string) => void;
  onClose: () => void;
  theme: Theme;
}

export function SearchSheet({
  visible,
  products,
  loading,
  stage,
  round,
  onSelectProduct,
  onSelectSkip,
  onSelectAttribute,
  onClose,
  theme,
}: SearchSheetProps) {
  const { width, height: SCREEN_HEIGHT } = useWindowDimensions();
  const isDesktop = width >= 768;
  const containerWidth = isDesktop ? 450 : width;
  const horizontalPadding = 16;

  const offset = useSharedValue(isDesktop ? containerWidth : SCREEN_HEIGHT);
  const backdropOpacity = useSharedValue(0);

  React.useEffect(() => {
    if (visible) {
      offset.value = withTiming(0, { duration: 300 });
      backdropOpacity.value = withTiming(0.5, { duration: 300 });
    } else {
      offset.value = withTiming(isDesktop ? containerWidth : SCREEN_HEIGHT, { duration: 250 });
      backdropOpacity.value = withTiming(0, { duration: 250 });
    }
  }, [visible, isDesktop, containerWidth, SCREEN_HEIGHT]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [isDesktop ? { translateX: offset.value } : { translateY: offset.value }],
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const getImageUri = (item: Product): string | null => {
    if (!item.images) return null;
    try {
      const parsed = typeof item.images === "string" ? JSON.parse(item.images) : item.images;
      const first = Array.isArray(parsed) ? parsed[0] : parsed;
      if (typeof first === "string") {
        return first.startsWith("http") ? first : `${IMAGE_CDN}${first}`;
      }
    } catch {
      if (typeof item.images === "string") {
        return item.images.startsWith("http") ? item.images : `${IMAGE_CDN}${item.images}`;
      }
    }
    return null;
  };

  if (!visible) return null;

  let title = "Pick a product";
  let subtitle = "Select one you like, or Skip to see different options";
  if (stage === "attribute") {
    title = "What do you like?";
    subtitle = "Tell me what to match for similar items";
  } else if (stage === "similar") {
    title = "Similar Items";
    subtitle = "Tap any product to view details";
  }

  const attributes = ["Color", "Fabric", "Fit", "Something else"];

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View
        style={[styles.overlay, isDesktop && { flexDirection: "row", justifyContent: "flex-end" }]}
      >
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <TouchableOpacity activeOpacity={1} onPress={onClose} style={StyleSheet.absoluteFill} />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.background,
              width: containerWidth,
              height: isDesktop ? "100%" : undefined,
              maxHeight: isDesktop ? "100%" : "90%",
              bottom: 0,
              top: isDesktop ? 0 : undefined,
              right: isDesktop ? 0 : undefined,
              alignSelf: isDesktop ? undefined : "center",
              borderRadius: 0,
              borderTopLeftRadius: 24,
              borderBottomLeftRadius: isDesktop ? 24 : 0,
              borderTopRightRadius: isDesktop ? 0 : 24,
            },
            sheetStyle,
          ]}
        >
          {!isDesktop && <View style={styles.handle} />}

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
                <MaterialIcons
                  name="auto-awesome"
                  size={14}
                  color={theme.colors.primaryForeground}
                />
              </Box>
              <Text variant="body" fontWeight="700">
                {title}
              </Text>
            </Box>
            <TouchableOpacity onPress={onClose}>
              <MaterialIcons name="close" size={24} color={theme.colors.mutedForeground} />
            </TouchableOpacity>
          </Box>

          <Box paddingHorizontal="l" marginBottom="m" gap="xs">
            {/* Step indicator for pick/attribute phases */}
            {stage !== "similar" && (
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
                    <Text variant="body" fontWeight="500">
                      {attr}
                    </Text>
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
              <Text variant="body" fontWeight="700" marginTop="m">
                No results found
              </Text>
              <Text variant="caption" color="mutedForeground" marginTop="s" textAlign="center">
                Try different keywords
              </Text>
            </Box>
          ) : (
            <>
              <ScrollView
                style={styles.scrollContainer}
                contentContainerStyle={[
                  styles.scrollContent,
                  { paddingHorizontal: horizontalPadding },
                ]}
              >
                <View style={[styles.grid, { justifyContent: "space-between" }]}>
                  {products.map((item) => {
                    const imageUri = getImageUri(item);
                    return (
                      <TouchableOpacity
                        key={item.id}
                        onPress={() => onSelectProduct(item.id)}
                        activeOpacity={0.8}
                        style={{ width: "48%", marginBottom: 16 }}
                        disabled={loading}
                      >
                        <Box backgroundColor="card" borderRadius="m" overflow="hidden">
                          {imageUri ? (
                            <Image
                              source={{ uri: imageUri }}
                              style={{ width: "100%", aspectRatio: 0.8 }}
                              resizeMode="cover"
                            />
                          ) : (
                            <View
                              style={{
                                width: "100%",
                                aspectRatio: 0.8,
                                backgroundColor: theme.colors.muted,
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              <MaterialIcons
                                name="image"
                                size={32}
                                color={theme.colors.mutedForeground}
                              />
                            </View>
                          )}
                          <Box padding="s">
                            <Text
                              variant="caption"
                              numberOfLines={1}
                              fontSize={12}
                              fontWeight="600"
                            >
                              {item.brand}
                            </Text>
                            <Text
                              variant="caption"
                              numberOfLines={1}
                              fontSize={11}
                              color="mutedForeground"
                              marginBottom="xs"
                            >
                              {item.title}
                            </Text>
                            <Text variant="caption" fontWeight="700" color="primary" fontSize={11}>
                              {item.currency} {item.price?.toLocaleString()}
                            </Text>
                          </Box>
                        </Box>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
              {stage === "initial" && (
                <Box
                  padding="m"
                  backgroundColor="background"
                  borderTopWidth={1}
                  borderTopColor="border"
                  style={styles.footer}
                >
                  <TouchableOpacity onPress={onSelectSkip} disabled={loading}>
                    <Box
                      backgroundColor="card"
                      padding="m"
                      borderRadius="full"
                      alignItems="center"
                      borderWidth={1}
                      borderColor="border"
                    >
                      <Text variant="body" fontWeight="600">
                        Skip
                      </Text>
                    </Box>
                  </TouchableOpacity>
                </Box>
              )}
            </>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000",
  },
  sheet: {
    position: "absolute",
    paddingBottom: 34,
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
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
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
