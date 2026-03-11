import React from "react";
import {
  View,
  TouchableOpacity,
  Image,
  Dimensions,
  StyleSheet,
  Modal,
  ScrollView,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Product } from "@/types/chat";
import { IMAGE_CDN } from "@/utils/cfg";
import { MaterialIcons } from "@expo/vector-icons";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const CARD_WIDTH = (SCREEN_WIDTH - 48) / 2;

interface DeepSearchSheetProps {
  visible: boolean;
  products: Product[];
  isSearching: boolean;
  isSelecting: boolean;
  onSelect: (productId: number) => void;
  onClose: () => void;
  onRetry?: () => void;
  theme: Theme;
}

export function DeepSearchSheet({
  visible,
  products,
  isSearching,
  isSelecting,
  onSelect,
  onClose,
  onRetry,
  theme,
}: DeepSearchSheetProps) {
  const translateY = useSharedValue(400);
  const backdropOpacity = useSharedValue(0);

  React.useEffect(() => {
    if (visible) {
      translateY.value = withSpring(0, { damping: 25, stiffness: 300 });
      backdropOpacity.value = withTiming(0.5, { duration: 200 });
    } else {
      translateY.value = withTiming(400, { duration: 200 });
      backdropOpacity.value = withTiming(0, { duration: 200 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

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

  if (!visible && products.length === 0) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <TouchableOpacity activeOpacity={1} onPress={onClose} style={StyleSheet.absoluteFill} />
        </Animated.View>

        <Animated.View
          style={[styles.sheet, { backgroundColor: theme.colors.background }, sheetStyle]}
        >
          <View style={styles.handle} />

          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="space-between"
            paddingHorizontal="m"
            marginBottom="m"
          >
            <Box flexDirection="row" alignItems="center">
              <Box
                backgroundColor="primary"
                paddingHorizontal="s"
                paddingVertical="xs"
                borderRadius="full"
                flexDirection="row"
                alignItems="center"
                marginRight="s"
              >
                <MaterialIcons
                  name="auto-awesome"
                  size={14}
                  color={theme.colors.primaryForeground}
                />
              </Box>
              <Text variant="body" fontWeight="700" color="foreground">
                Deep Search
              </Text>
            </Box>
            <TouchableOpacity onPress={onClose}>
              <Box
                width={28}
                height={28}
                borderRadius="full"
                backgroundColor="muted"
                alignItems="center"
                justifyContent="center"
              >
                <MaterialIcons name="close" size={16} color={theme.colors.mutedForeground} />
              </Box>
            </TouchableOpacity>
          </Box>

          <Box paddingHorizontal="m" marginBottom="m">
            <Text variant="caption" color="mutedForeground">
              {products.length === 0
                ? "Try different keywords or adjust your search criteria"
                : "Select a product"}
            </Text>
          </Box>

          {products.length === 0 ? (
            <Box
              flex={1}
              alignItems="center"
              justifyContent="center"
              paddingHorizontal="xl"
              paddingVertical="xl"
            >
              <MaterialIcons name="search-off" size={48} color={theme.colors.mutedForeground} />
              <Text
                variant="body"
                fontWeight="700"
                color="foreground"
                marginTop="m"
                textAlign="center"
              >
                No results found
              </Text>
              <Text variant="caption" color="mutedForeground" marginTop="s" textAlign="center">
                We couldn&apos;t find anything for your search. Try different keywords.
              </Text>
              {onRetry && (
                <TouchableOpacity onPress={onRetry} style={{ marginTop: 16 }}>
                  <Box
                    backgroundColor="primary"
                    paddingHorizontal="m"
                    paddingVertical="s"
                    borderRadius="full"
                    flexDirection="row"
                    alignItems="center"
                  >
                    <MaterialIcons
                      name="refresh"
                      size={16}
                      color={theme.colors.primaryForeground}
                    />
                    <Text
                      variant="caption"
                      fontWeight="700"
                      color="primaryForeground"
                      marginLeft="xs"
                    >
                      Edit Search
                    </Text>
                  </Box>
                </TouchableOpacity>
              )}
            </Box>
          ) : (
            <ScrollView
              style={styles.scrollContainer}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
              <View style={styles.grid}>
                {products.map((item) => {
                  const imageUri = getImageUri(item);
                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => onSelect(item.id)}
                      activeOpacity={0.8}
                      style={styles.cardContainer}
                    >
                      <Box backgroundColor="card" borderRadius="m" overflow="hidden">
                        {imageUri ? (
                          <Image
                            source={{ uri: imageUri }}
                            style={styles.cardImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <View
                            style={[
                              styles.cardImage,
                              {
                                backgroundColor: theme.colors.muted,
                                alignItems: "center",
                                justifyContent: "center",
                              },
                            ]}
                          >
                            <MaterialIcons
                              name="image"
                              size={32}
                              color={theme.colors.mutedForeground}
                            />
                          </View>
                        )}
                        <Box padding="s">
                          <Text variant="caption" numberOfLines={2} fontSize={12} marginBottom="xs">
                            {item.title}
                          </Text>
                          <Box flexDirection="row" alignItems="center">
                            <Text variant="caption" fontWeight="700" color="primary" fontSize={11}>
                              {item.currency} {item.price?.toFixed(0)}
                            </Text>
                          </Box>
                        </Box>
                      </Box>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          )}

          {(isSearching || isSelecting) && (
            <Box
              position="absolute"
              top={0}
              left={0}
              right={0}
              bottom={0}
              backgroundColor="background"
              opacity={0.9}
              alignItems="center"
              justifyContent="center"
              zIndex={10}
            >
              <Box alignItems="center">
                <MaterialIcons name="auto-awesome" size={40} color={theme.colors.primary} />
                <Text variant="body" color="primary" marginTop="s">
                  {isSelecting ? "Finding similar items..." : "Searching..."}
                </Text>
              </Box>
            </Box>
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
    maxHeight: "70%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingBottom: 34,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 24,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: "#ccc",
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 12,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 12,
    gap: 12,
  },
  cardContainer: {
    width: CARD_WIDTH,
  },
  cardImage: {
    width: "100%",
    height: CARD_WIDTH * 1.2,
  },
});
