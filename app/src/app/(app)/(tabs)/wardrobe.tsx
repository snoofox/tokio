import React, { useState, useCallback } from "react";
import {
  useWindowDimensions,
  TouchableOpacity,
  Modal,
  ScrollView,
  Platform,
  Alert,
  RefreshControl,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Tabs } from "expo-router";

import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Theme } from "@/theme";
import { ShadowBox } from "@/components/ui/shadow-box";
import { IMAGE_CDN } from "@/utils/cfg";
import http from "@/utils/http";
import { WardrobeItem } from "@/types/api";
import EmptySvg from "@/assets/svg/undraw_empty_4zx0.svg";
import WardrobeSkeleton from "@/components/skeletons/wardrobe-skeleton";
import { ErrorHandler } from "@/components/errors";
import { ScreenHeader } from "@/components/screen-header";
import { DesktopContainer } from "@/components/desktop-container";

const FASHION_CATEGORIES = [
  "Tops",
  "Bottoms",
  "Dresses",
  "Outerwear",
  "Footwear",
  "Bags",
  "Jewellery",
  "Ethnicwear",
  "Activewear",
  "Innerwear",
  "Headwear",
];

function getCols(w: number): number {
  if (w >= 1024) return 4;
  if (w >= 768) return 3;
  return 2;
}
export default function Wardrobe() {
  const theme = useTheme<Theme>();
  const { width } = useWindowDimensions();
  const cols = getCols(width);
  const queryClient = useQueryClient();

  const {
    data: items,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery<WardrobeItem[]>({
    queryKey: ["/wardrobe"],
  });

  const [isModalVisible, setIsModalVisible] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setSelectedImage(result.assets[0].uri);
    }
  };

  const addItemMutation = useMutation({
    mutationFn: async (data: { image: string; title: string; category: string }) => {
      const formData = new FormData();

      if (Platform.OS === "web") {
        const response = await fetch(data.image);
        const blob = await response.blob();
        const ext = blob.type === "image/png" ? ".png" : ".jpg";
        const filename = `wardrobe${ext}`;
        formData.append("image", blob, filename);
      } else {
        let filename = data.image.split("/").pop() || "wardrobe.jpg";
        if (!filename.match(/\.(jpg|jpeg|png|webp)$/i)) {
          filename += ".jpg";
        }
        formData.append("image", {
          uri: data.image,
          name: filename,
          type: "image/jpeg",
        } as unknown as Blob);
      }

      const uploadRes = await http.post("/auth/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const imageUrl = uploadRes.data.path;

      return http.post("/wardrobe", {
        image: imageUrl,
        title: data.title,
        category: data.category,
      });
    },
    onSuccess: () => {
      setNewTitle("");
      setNewCategory("");
      setSelectedImage(null);
      setIsModalVisible(false);
      queryClient.invalidateQueries({ queryKey: ["/wardrobe"] });
    },
    onError: (error) => {
      console.error("Failed to add wardrobe item", error);
      Alert.alert("Error", "Failed to add item to wardrobe.");
    },
    onSettled: () => {
      setIsUploading(false);
    },
  });

  const handleAddItem = async () => {
    if (!selectedImage || !newTitle.trim()) {
      Alert.alert("Error", "Please provide at least an image and a title.");
      return;
    }

    setIsUploading(true);
    addItemMutation.mutate({
      image: selectedImage,
      title: newTitle,
      category: newCategory,
    });
  };

  const deleteItemMutation = useMutation({
    mutationFn: (id: number) => http.delete(`/wardrobe/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/wardrobe"] });
    },
    onError: () => {
      Alert.alert("Error", "Failed to delete item.");
    },
  });

  const handleDeleteItem = (id: number) => {
    Alert.alert("Delete Item", "Are you sure you want to remove this item from your wardrobe?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteItemMutation.mutate(id);
        },
      },
    ]);
  };

  const renderItem = ({ item }: { item: WardrobeItem }) => (
    <Box padding="s">
      <Card variant="flat" padding="none" overflow="hidden" backgroundColor="card">
        <Box width="100%" style={{ aspectRatio: 0.75 }} backgroundColor="muted">
          <Image
            source={item.Image.startsWith("http") ? item.Image : `${IMAGE_CDN}${item.Image}`}
            style={{ width: "100%", height: "100%" }}
            contentFit="cover"
            transition={200}
            recyclingKey={item.ID.toString()}
          />
          <TouchableOpacity
            style={{ position: "absolute", top: 8, right: 8 }}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              handleDeleteItem(item.ID);
            }}
          >
            <Box
              backgroundColor="destructive"
              padding="xs"
              borderRadius="s"
              borderWidth={2}
              borderColor="border"
            >
              <MaterialIcons name="delete-outline" size={20} color="white" />
            </Box>
          </TouchableOpacity>
        </Box>
        <Box padding="m">
          <Text variant="body" fontWeight="700" numberOfLines={1}>
            {item.Title}
          </Text>
          {item.Category ? (
            <Text variant="caption" color="mutedForeground" numberOfLines={2} marginTop="xs">
              {item.Category}
            </Text>
          ) : null}
        </Box>
      </Card>
    </Box>
  );

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "bottom"]}
    >
      <Tabs.Screen
        options={{
          header: () => (
            <ScreenHeader
              rightElement={
                <TouchableOpacity
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    setIsModalVisible(true);
                  }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  style={{ marginRight: 8 }}
                >
                  <Box
                    width={40}
                    height={40}
                    borderRadius="full"
                    backgroundColor="primary"
                    alignItems="center"
                    justifyContent="center"
                    style={{
                      shadowColor: theme.colors.primary,
                      shadowOffset: { width: 0, height: 4 },
                      shadowOpacity: 0.3,
                      shadowRadius: 4,
                      elevation: 4,
                    }}
                  >
                    <MaterialIcons name="add" size={24} color={theme.colors.primaryForeground} />
                  </Box>
                </TouchableOpacity>
              }
            />
          ),
        }}
      />
      <DesktopContainer>
        <Box flex={1} backgroundColor="background">
          {isLoading ? (
            <WardrobeSkeleton />
          ) : error ? (
            <ErrorHandler error={error} onRetry={() => refetch()} />
          ) : (
            <FlashList
              data={items}
              renderItem={renderItem}
              numColumns={cols}
              overScrollMode="never"
              keyExtractor={(item) => item.ID.toString()}
              contentContainerStyle={{
                padding: theme.spacing.s,
                paddingBottom: 100,
              }}
              refreshControl={
                <RefreshControl
                  refreshing={isRefetching}
                  onRefresh={onRefresh}
                  tintColor={theme.colors.primary}
                  colors={[theme.colors.primary]}
                />
              }
              ListEmptyComponent={() => (
                <Box flex={1} alignItems="center" justifyContent="center" paddingTop="xxl">
                  <EmptySvg width={200} height={150} style={{ marginBottom: 24 }} />
                  <Text variant="subheader" marginTop="m" textAlign="center">
                    Your wardrobe is empty
                  </Text>
                  <Text variant="body" color="mutedForeground" textAlign="center" marginTop="s">
                    Start adding items you own to get better style advice.
                  </Text>
                  <Box marginTop="l">
                    <Button
                      label="Add First Item"
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        setIsModalVisible(true);
                      }}
                    />
                  </Box>
                </Box>
              )}
            />
          )}

          {/* Add Item Modal */}
          <Modal
            visible={isModalVisible}
            animationType="slide"
            transparent={false}
            onRequestClose={() => setIsModalVisible(false)}
          >
            <KeyboardAvoidingView behavior={"padding"} style={{ flex: 1 }}>
              <SafeAreaView
                style={{ flex: 1, backgroundColor: theme.colors.background }}
                edges={["top", "left", "right"]}
              >
                <Box flex={1} backgroundColor="background">
                  <Box
                    flexDirection="row"
                    justifyContent="space-between"
                    alignItems="center"
                    padding="m"
                    borderBottomWidth={3}
                    borderBottomColor="border"
                  >
                    <TouchableOpacity
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setIsModalVisible(false);
                      }}
                    >
                      <MaterialIcons name="close" size={28} color={theme.colors.foreground} />
                    </TouchableOpacity>
                  </Box>

                  <ScrollView
                    contentContainerStyle={{
                      padding: theme.spacing.m,
                      alignItems: "center",
                    }}
                    showsVerticalScrollIndicator={false}
                  >
                    <Box width="100%" maxWidth={400}>
                      <TouchableOpacity
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                          pickImage();
                        }}
                      >
                        <Box position="relative" marginBottom="m" marginRight="s">
                          <Box
                            position="absolute"
                            top={4}
                            left={4}
                            right={-4}
                            bottom={-4}
                            backgroundColor="shadow"
                            borderRadius="m"
                          />
                          <Box
                            width="100%"
                            style={{ aspectRatio: 1 }}
                            backgroundColor="muted"
                            borderRadius="m"
                            borderWidth={3}
                            borderStyle={selectedImage ? "solid" : "dashed"}
                            borderColor="border"
                            justifyContent="center"
                            alignItems="center"
                            overflow="hidden"
                          >
                            {selectedImage ? (
                              <Image
                                source={selectedImage}
                                style={{ width: "100%", height: "100%" }}
                                contentFit="cover"
                              />
                            ) : (
                              <Box alignItems="center">
                                <MaterialIcons
                                  name="add-a-photo"
                                  size={48}
                                  color={theme.colors.mutedForeground}
                                />
                                <Text variant="caption" marginTop="s">
                                  Tap to upload photo
                                </Text>
                              </Box>
                            )}
                          </Box>
                        </Box>
                      </TouchableOpacity>

                      <Input
                        label="Title"
                        placeholder="e.g. Vintage Denim Jacket"
                        value={newTitle}
                        onChangeText={setNewTitle}
                        marginBottom="m"
                      />

                      <Box width="100%" marginBottom="xl">
                        <Text variant="body" fontWeight="700" marginBottom="s">
                          Category
                        </Text>
                        <Box flexDirection="row" flexWrap="wrap">
                          {FASHION_CATEGORIES.map((cat) => {
                            const selected = newCategory === cat;
                            return (
                              <TouchableOpacity
                                key={cat}
                                onPress={() => {
                                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                  setNewCategory(cat);
                                }}
                                style={{ marginRight: 8, marginBottom: 8 }}
                              >
                                <ShadowBox
                                  padding="none"
                                  offset={selected ? 3 : 0}
                                  backgroundColor={selected ? "primary" : "muted"}
                                  borderColor="border"
                                  borderRadius="full"
                                >
                                  <Box paddingHorizontal="l" paddingVertical="s">
                                    <Text color={selected ? "primaryForeground" : "foreground"}>
                                      {cat}
                                    </Text>
                                  </Box>
                                </ShadowBox>
                              </TouchableOpacity>
                            );
                          })}
                        </Box>
                      </Box>

                      <Button
                        label={isUploading ? "Adding..." : "Add to Wardrobe"}
                        onPress={handleAddItem}
                        isLoading={isUploading}
                        block
                      />
                    </Box>
                  </ScrollView>
                </Box>
              </SafeAreaView>
            </KeyboardAvoidingView>
          </Modal>
        </Box>
      </DesktopContainer>
    </SafeAreaView>
  );
}
