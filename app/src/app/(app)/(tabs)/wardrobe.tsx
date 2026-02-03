import React, { useState } from "react";
import {
  useWindowDimensions,
  Image,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  ScrollView,
  Platform,
  Alert,
} from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import useSWR from "swr";

import { Box, Text } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Theme } from "@/theme";
import { IMAGE_CDN } from "@/utils/cfg";
import http from "@/utils/http";
import { WardrobeItem } from "@/types/api";

const FASHION_CATEGORIES = [
  "Tops",
  "Bottoms",
  "Outerwear",
  "Dresses",
  "Footwear",
  "Accessories",
  "Bags",
  "Jewelry",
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

  const {
    data: items,
    isLoading,
    mutate,
  } = useSWR<WardrobeItem[]>("/wardrobe");

  const [isModalVisible, setIsModalVisible] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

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

  const handleAddItem = async () => {
    if (!selectedImage || !newTitle.trim()) {
      Alert.alert("Error", "Please provide at least an image and a title.");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();

      if (Platform.OS === "web") {
        const response = await fetch(selectedImage);
        const blob = await response.blob();
        const ext = blob.type === "image/png" ? ".png" : ".jpg";
        const filename = `wardrobe${ext}`;
        formData.append("image", blob, filename);
      } else {
        let filename = selectedImage.split("/").pop() || "wardrobe.jpg";
        if (!filename.match(/\.(jpg|jpeg|png|webp)$/i)) {
          filename += ".jpg";
        }
        formData.append("image", {
          uri: selectedImage,
          name: filename,
          type: "image/jpeg",
        } as any);
      }

      const uploadRes = await http.post("/auth/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const imageUrl = uploadRes.data.path;

      await http.post("/wardrobe", {
        image: imageUrl,
        title: newTitle,
        category: newCategory,
      });

      setNewTitle("");
      setNewCategory("");
      setSelectedImage(null);
      setIsModalVisible(false);
      mutate();
    } catch (error) {
      console.error("Failed to add wardrobe item", error);
      Alert.alert("Error", "Failed to add item to wardrobe.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteItem = (id: number) => {
    Alert.alert(
      "Delete Item",
      "Are you sure you want to remove this item from your wardrobe?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await http.delete(`/wardrobe/${id}`);
              mutate();
            } catch (error) {
              Alert.alert("Error", "Failed to delete item.");
            }
          },
        },
      ],
    );
  };

  const renderItem = ({ item }: { item: WardrobeItem }) => (
    <Box padding="s">
      <Card
        variant="flat"
        padding="none"
        overflow="hidden"
        backgroundColor="card"
      >
        <Box width="100%" style={{ aspectRatio: 0.75 }} backgroundColor="muted">
          <Image
            source={{
              uri: item.Image.startsWith("http")
                ? item.Image
                : `${IMAGE_CDN}${item.Image}`,
            }}
            style={{ width: "100%", height: "100%" }}
            resizeMode="cover"
          />
          <TouchableOpacity
            style={{ position: "absolute", top: 8, right: 8 }}
            onPress={() => handleDeleteItem(item.ID)}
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
            <Text
              variant="caption"
              color="mutedForeground"
              numberOfLines={2}
              marginTop="xs"
            >
              {item.Category}
            </Text>
          ) : null}
        </Box>
      </Card>
    </Box>
  );

  return (
    <Box flex={1} backgroundColor="background">
      <Box
        padding="m"
        flexDirection="row"
        justifyContent="space-between"
        alignItems="center"
      >
        <Box>
          <Text variant="header">Wardrobe</Text>
          <Text variant="caption">Manage your personal items</Text>
        </Box>
        <TouchableOpacity onPress={() => setIsModalVisible(true)}>
          <Box
            backgroundColor="primary"
            width={48}
            height={48}
            borderRadius="s"
            justifyContent="center"
            alignItems="center"
            borderWidth={3}
            borderColor="border"
            style={{
              shadowColor: "#000",
              shadowOffset: { width: 3, height: 3 },
              shadowOpacity: 1,
              shadowRadius: 0,
              elevation: 3,
            }}
          >
            <MaterialIcons name="add" size={32} color="white" />
          </Box>
        </TouchableOpacity>
      </Box>

      {isLoading ? (
        <Box flex={1} justifyContent="center" alignItems="center">
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </Box>
      ) : (
        <FlashList
          data={items}
          renderItem={renderItem}
          numColumns={cols}
          keyExtractor={(item) => item.ID.toString()}
          contentContainerStyle={{
            padding: theme.spacing.s,
            paddingBottom: 100,
          }}
          ListEmptyComponent={() => (
            <Box
              flex={1}
              alignItems="center"
              justifyContent="center"
              paddingTop="xxl"
            >
              <Image
                source={require("@/assets/svg/undraw_empty_4zx0.svg")}
                style={{
                  width: 200,
                  height: 150,
                  marginBottom: 24,
                }}
                resizeMode="contain"
              />
              <Text variant="subheader" marginTop="m" textAlign="center">
                Your wardrobe is empty
              </Text>
              <Text
                variant="body"
                color="mutedForeground"
                textAlign="center"
                marginTop="s"
              >
                Start adding items you own to get better style advice.
              </Text>
              <Box marginTop="l">
                <Button
                  label="Add First Item"
                  onPress={() => setIsModalVisible(true)}
                />
              </Box>
            </Box>
          )}
        />
      )}

      {/* Add Item Modal */}
      <Modal visible={isModalVisible} animationType="slide" transparent={false}>
        <Box flex={1} backgroundColor="background">
          <Box
            flexDirection="row"
            justifyContent="space-between"
            alignItems="center"
            padding="m"
            borderBottomWidth={1}
            borderBottomColor="border"
          >
            <TouchableOpacity onPress={() => setIsModalVisible(false)}>
              <MaterialIcons
                name="close"
                size={28}
                color={theme.colors.foreground}
              />
            </TouchableOpacity>
            <Text variant="subheader">Add Item</Text>
            <Box width={28} />
          </Box>

          <ScrollView
            contentContainerStyle={{
              padding: theme.spacing.m,
              alignItems: "center",
            }}
          >
            <Box width="100%" maxWidth={400}>
              <TouchableOpacity onPress={pickImage}>
                <Box
                  width="100%"
                  style={{ aspectRatio: 1 }}
                  backgroundColor="muted"
                  borderRadius="m"
                  borderWidth={selectedImage ? 3 : 3}
                  borderStyle={selectedImage ? "solid" : "dashed"}
                  borderColor="border"
                  justifyContent="center"
                  alignItems="center"
                  overflow="hidden"
                  marginBottom="m"
                >
                  {selectedImage ? (
                    <Image
                      source={{ uri: selectedImage }}
                      style={{ width: "100%", height: "100%" }}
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
                  {FASHION_CATEGORIES.map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => setNewCategory(cat)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 20,
                        backgroundColor:
                          newCategory === cat
                            ? theme.colors.primary
                            : theme.colors.muted,
                        marginRight: 8,
                        marginBottom: 8,
                        borderWidth: 2,
                        borderColor:
                          newCategory === cat
                            ? theme.colors.primary
                            : theme.colors.border,
                      }}
                    >
                      <Text
                        color={newCategory === cat ? "white" : "foreground"}
                        fontWeight={newCategory === cat ? "bold" : "normal"}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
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
      </Modal>
    </Box>
  );
}
