import React, { useState, useCallback } from "react";
import { TouchableOpacity, Modal, ScrollView, Platform, RefreshControl } from "react-native";
import { useLayout } from "@/hooks/use-layout";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Theme } from "@/theme";
import http, { getAuthHeaders } from "@/libs/http";
import { BASE_URL } from "@/utils/cfg";
import { WardrobeItem } from "@/types/api";
import EmptySvg from "@/assets/svg/undraw_empty_4zx0.svg";
import { Shimmer } from "@/components/ui/shimmer";
import { ErrorHandler } from "@/components/errors";
import { ScreenHeader } from "@/components/ui/header";
import { DesktopContainer } from "@/components/ui/container";
import { ProductCard } from "@/components/ui/card";
import { toast } from "@/libs/toast";

const FASHION_CATEGORIES = [
  "Tops",
  "Bottoms",
  "Dresses",
  "Outerwear",
  "Footwear",
  "Bags",
  "Jewellery",
  "Headwear",
  "Activewear",
  "Ethnicwear",
  "Innerwear",
  "Accessories",
];

export default function Wardrobe() {
  const theme = useTheme<Theme>();
  const { cols } = useLayout();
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
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      toast.error("Please allow access to your photo library.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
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

      const authHeaders = await getAuthHeaders();
      const resp = await fetch(`${BASE_URL}/auth/upload`, {
        method: "POST",
        headers: authHeaders,
        body: formData,
      });

      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.error ?? `${resp.status}`);
      }

      const { path: imageUrl } = await resp.json();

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
      toast.error("Failed to add item to wardrobe.");
    },
    onSettled: () => {
      setIsUploading(false);
    },
  });

  const handleAddItem = async () => {
    if (!selectedImage || !newTitle.trim()) {
      toast.info("Please provide at least an image and a title.");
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
      toast.error("Failed to delete item.");
    },
  });

  const renderItem = ({ item }: { item: WardrobeItem }) => (
    <Box padding="s">
      <ProductCard
        id={item.ID.toString()}
        image={item.Image}
        title={item.Title}
        price=""
        currency=""
        onPress={() => {}}
        overlay={
          <TouchableOpacity
            style={{ position: "absolute", top: 8, right: 8 }}
            onPress={() => deleteItemMutation.mutate(item.ID)}
          >
            <Box
              backgroundColor="destructive"
              padding="xs"
              borderRadius="m"
              borderWidth={1}
              borderColor="muted"
            >
              <MaterialIcons name="delete-outline" size={20} color="white" />
            </Box>
          </TouchableOpacity>
        }
      />
    </Box>
  );

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "bottom"]}
    >
      <DesktopContainer>
        <ScreenHeader
          showBackButton
          rightElement={
            <TouchableOpacity
              onPress={() => setIsModalVisible(true)}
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
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.08,
                  shadowRadius: 6,
                  elevation: 2,
                }}
              >
                <MaterialIcons name="add" size={24} color={theme.colors.primaryForeground} />
              </Box>
            </TouchableOpacity>
          }
        />
        <Box flex={1} backgroundColor="background">
          {isLoading ? (
            <Skeleton />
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
                    <Button label="Add First Item" onPress={() => setIsModalVisible(true)} />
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
                    borderBottomWidth={1}
                    borderBottomColor="muted"
                  >
                    <TouchableOpacity
                      onPress={() => {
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
                      <TouchableOpacity onPress={pickImage}>
                        <Box position="relative" marginBottom="m" marginRight="s">
                          <Box
                            width="100%"
                            style={{ aspectRatio: 1 }}
                            backgroundColor="muted"
                            borderRadius="m"
                            borderWidth={selectedImage ? 0 : 1}
                            borderStyle={selectedImage ? "solid" : "dashed"}
                            borderColor="muted"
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
                        <Text variant="bodyBold" marginBottom="s">
                          Category
                        </Text>
                        <Box flexDirection="row" flexWrap="wrap">
                          {FASHION_CATEGORIES.map((cat) => {
                            const selected = newCategory === cat;
                            return (
                              <TouchableOpacity
                                key={cat}
                                onPress={() => {
                                  setNewCategory(cat);
                                }}
                                style={{ marginRight: 8, marginBottom: 8 }}
                              >
                                <Box
                                  backgroundColor={selected ? "primary" : "muted"}
                                  borderRadius="full"
                                >
                                  <Box paddingHorizontal="l" paddingVertical="s">
                                    <Text color={selected ? "primaryForeground" : "foreground"}>
                                      {cat}
                                    </Text>
                                  </Box>
                                </Box>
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

const SkeletonItem = () => (
  <Box padding="s">
    <Box borderRadius="m" padding="none" overflow="hidden" backgroundColor="card">
      <Box width="100%" style={{ aspectRatio: 0.75 }} backgroundColor="muted">
        <Shimmer width="100%" height="100%" borderRadius={0} />
        <Box position="absolute" top={8} right={8}>
          <Shimmer width={32} height={32} borderRadius={6} />
        </Box>
      </Box>
      <Box padding="m">
        <Shimmer height={14} width="90%" style={{ marginBottom: 6 }} />
        <Shimmer height={14} width="60%" />
      </Box>
    </Box>
  </Box>
);

const Skeleton = () => {
  const theme = useTheme<Theme>();
  const { cols } = useLayout();

  const data = Array.from({ length: 8 }, (_, i) => ({ id: i }));

  return (
    <Box flex={1} backgroundColor="background" testID="wardrobe-skeleton">
      <Box
        flexDirection="row"
        justifyContent="space-between"
        alignItems="center"
        paddingHorizontal="m"
        paddingVertical="m"
        backgroundColor="background"
      >
        <Shimmer height={28} width={120} borderRadius={4} />
        <Shimmer height={40} width={40} borderRadius={20} />
      </Box>
      <FlashList
        data={data}
        numColumns={cols}
        key={cols}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: theme.spacing.s,
          paddingBottom: 100,
        }}
        keyExtractor={(item) => item.id.toString()}
        renderItem={() => <SkeletonItem />}
      />
    </Box>
  );
};
