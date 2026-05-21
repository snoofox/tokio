import React, { useState } from "react";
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

import { AxiosError, isAxiosError } from "axios";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Theme } from "@/theme";
import { QueryError, WardrobeItem } from "@/types/api";
import { Shimmer } from "@/components/ui/shimmer";
import { ScreenHeader } from "@/components/ui/header";
import { DesktopContainer } from "@/components/ui/container";
import { ProductCard } from "@/components/ui/card";
import { toast } from "@/libs/toast";
import { UploadResponse } from "@/types/api";
import EmptySvg from "@/assets/svg/undraw_empty_4zx0.svg";
import http from "@/libs/http";
import Await from "@/components/ui/await";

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
  const qc = useQueryClient();

  const { data: items, ...query } = useQuery<WardrobeItem[], QueryError>({
    queryKey: ["/wardrobe"],
  });

  const [isModalVisible, setIsModalVisible] = useState(false);
  const [title, setTitle] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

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

  const addMutation = useMutation({
    mutationFn: async ({
      image,
      title,
      category,
    }: {
      image: string | null;
      title: string;
      category: string;
    }) => {
      if (!image || !title.trim()) {
        toast.info("Please provide at least an image and a title.");
        return;
      }

      const fd = new FormData();

      if (Platform.OS === "web") {
        const response = await fetch(image);
        const blob = await response.blob();
        const ext = blob.type === "image/png" ? ".png" : ".jpg";
        const filename = `wardrobe${ext}`;
        fd.append("image", blob, filename);
      } else {
        let filename = image.split("/").pop() || "wardrobe.jpg";
        if (!filename.match(/\.(jpg|jpeg|png|webp)$/i)) {
          filename += ".jpg";
        }

        fd.append("image", {
          uri: image,
          name: filename,
          type: "image/jpeg",
        } as unknown as Blob);
      }

      const resp = await http.post<UploadResponse>("/auth/upload", fd, {
        skipAuth: true,
      });

      return http.post("/wardrobe", {
        image: resp.data,
        title: title,
        category: category,
      });
    },
    onSuccess: () => {
      setTitle("");
      setNewCategory("");
      setSelectedImage(null);
      setIsModalVisible(false);
      qc.invalidateQueries({ queryKey: ["/wardrobe"] });
    },
    onError: (err) => {
      if (isAxiosError(err) && !err.response) throw { type: "network" };

      const axiosErr = err as AxiosError<{ error?: string }>;
      const msg = axiosErr.response?.data?.error || "Something went wrong";
      toast.error(msg);
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: (id: number) => http.delete(`/wardrobe/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/wardrobe"] });
    },
    onError: () => {
      toast.error("Failed to delete item.");
    },
  });

  return (
    <Await state={query} fallback={<Skeleton />}>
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
            <FlashList
              data={items}
              renderItem={({ item }) => (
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
              )}
              numColumns={cols}
              overScrollMode="never"
              keyExtractor={(item) => item.ID.toString()}
              contentContainerStyle={{
                padding: theme.spacing.s,
                paddingBottom: 100,
              }}
              refreshControl={
                <RefreshControl
                  refreshing={query.isRefetching}
                  onRefresh={query.refetch}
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
                          value={title}
                          onChangeText={setTitle}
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
                          label={addMutation.isPending ? "Adding..." : "Add to Wardrobe"}
                          onPress={() => {
                            addMutation.mutate({
                              image: selectedImage,
                              title: title,
                              category: newCategory,
                            });
                          }}
                          isLoading={addMutation.isPending}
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
    </Await>
  );
}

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
        renderItem={() => (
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
        )}
      />
    </Box>
  );
};
