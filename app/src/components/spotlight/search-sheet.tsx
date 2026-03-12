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
  stage: "initial" | "similar";
  onSelect: (productId: number) => void;
  onClose: () => void;
  theme: Theme;
}

export function SearchSheet({
  visible,
  products,
  loading,
  stage,
  onSelect,
  onClose,
  theme,
}: SearchSheetProps) {
  const { width, height: SCREEN_HEIGHT } = useWindowDimensions();
  const isDesktop = width >= 768;
  const containerWidth = isDesktop ? Math.min(width * 0.8, 1100) : width;
  const numColumns = isDesktop ? 6 : 2;
  const gap = 12;
  const horizontalPadding = 24;
  const cardWidth = (containerWidth - horizontalPadding * 2 - gap * (numColumns - 1)) / numColumns;

  const translateY = useSharedValue(SCREEN_HEIGHT);
  const backdropOpacity = useSharedValue(0);

  React.useEffect(() => {
    if (visible) {
      translateY.value = withTiming(0, { duration: 300 });
      backdropOpacity.value = withTiming(0.5, { duration: 300 });
    } else {
      translateY.value = withTiming(SCREEN_HEIGHT, { duration: 250 });
      backdropOpacity.value = withTiming(0, { duration: 250 });
    }
  }, [visible, translateY, backdropOpacity, SCREEN_HEIGHT]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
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

  const title = stage === "initial" ? "Choose a product" : "Similar Products";
  const subtitle =
    stage === "initial" ? "Select one to find similar items" : "Tap any product to view details";

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <TouchableOpacity activeOpacity={1} onPress={onClose} style={StyleSheet.absoluteFill} />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.background,
              alignSelf: "center",
              width: containerWidth,
              maxHeight: isDesktop ? "85%" : "90%",
              bottom: isDesktop ? (SCREEN_HEIGHT - SCREEN_HEIGHT * 0.85) / 2 : 0,
              borderRadius: isDesktop ? 24 : 0,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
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

          <Box paddingHorizontal="l" marginBottom="m">
            <Text variant="caption" color="mutedForeground">
              {subtitle}
            </Text>
          </Box>

          {loading ? (
            <Box flex={1} alignItems="center" justifyContent="center" paddingVertical="xl">
              <ActivityIndicator size="large" color={theme.colors.primary} />
              <Text variant="caption" color="mutedForeground" marginTop="m">
                {stage === "initial" ? "Searching..." : "Finding similar items..."}
              </Text>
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
            <ScrollView
              style={styles.scrollContainer}
              contentContainerStyle={[
                styles.scrollContent,
                { paddingHorizontal: horizontalPadding },
              ]}
            >
              <View style={[styles.grid, { gap }]}>
                {products.map((item) => {
                  const imageUri = getImageUri(item);
                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => onSelect(item.id)}
                      activeOpacity={0.8}
                      style={{ width: cardWidth }}
                      disabled={loading}
                    >
                      <Box
                        backgroundColor="card"
                        borderRadius="m"
                        overflow="hidden"
                        borderWidth={1}
                        borderColor="border"
                      >
                        {imageUri ? (
                          <Image
                            source={{ uri: imageUri }}
                            style={{ width: "100%", height: cardWidth * 1.3 }}
                            resizeMode="cover"
                          />
                        ) : (
                          <View
                            style={{
                              width: "100%",
                              height: cardWidth * 1.3,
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
                          <Text variant="caption" numberOfLines={1} fontSize={12} fontWeight="600">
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
});
