import React, { useState, useRef } from "react";
import { TouchableOpacity, Platform, RefreshControl, TextInput } from "react-native";
import {
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetBackdrop,
  BottomSheetTextInput,
} from "@gorhom/bottom-sheet";
import { useLayout } from "@/hooks/use-layout";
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
import { Theme } from "@/theme";
import { AnyError, WardrobeItem } from "@/types/api";
import { Shimmer } from "@/components/ui/shimmer";
import { ScreenHeader } from "@/components/ui/header";
import { DesktopContainer } from "@/components/ui/container";
import { ProductCard } from "@/components/ui/card";
import { toast } from "@/libs/toast";
import { UploadResponse } from "@/types/api";
import EmptySvg from "@/assets/svg/undraw_empty_4zx0.svg";
import http from "@/libs/http";
import Await from "@/components/ui/await";

const InputComponent = Platform.OS === "web" ? TextInput : BottomSheetTextInput;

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
  "Sets",
];

export default function Wardrobe() {
  const theme = useTheme<Theme>();
  const { cols, isDesktop, width: windowWidth } = useLayout();
  const qc = useQueryClient();

  const query = useQuery<WardrobeItem[], AnyError>({
    queryKey: ["/wardrobe"],
  });

  const sheetRef = useRef<BottomSheetModal>(null);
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

      const resp = await http.post<UploadResponse>("/auth/upload", fd);

      return http.post("/wardrobe", {
        image: resp.data.path,
        title: title,
        category: category,
      });
    },
    onSuccess: () => {
      setTitle("");
      setNewCategory("");
      setSelectedImage(null);
      sheetRef.current?.dismiss();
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
    onMutate: async (id) => {
      const prev = qc.getQueryData<WardrobeItem[]>(["/wardrobe"]);
      qc.setQueryData<WardrobeItem[]>(
        ["/wardrobe"],
        (old) => old?.filter((i) => i.ID !== id) ?? [],
      );
      return { prev };
    },
    onError: (_, __, ctx) => {
      if (ctx?.prev) qc.setQueryData(["/wardrobe"], ctx.prev);
      toast.error("Failed to delete item.");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["/wardrobe"] });
    },
  });

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "bottom"]}
    >
      <DesktopContainer>
        <Await state={query} fallback={<Skeleton />} showBack>
          {(items) => (
            <>
              <ScreenHeader
                showBackButton
                rightElement={
                  <TouchableOpacity
                    testID="add-wardrobe-btn"
                    onPress={() => sheetRef.current?.present()}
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
                            testID={`delete-wardrobe-item-${item.ID}`}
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
                              <MaterialIcons
                                name="delete-outline"
                                size={20}
                                color={theme.colors.destructiveForeground}
                              />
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
                        <Button
                          label="Add First Item"
                          onPress={() => sheetRef.current?.present()}
                        />
                      </Box>
                    </Box>
                  )}
                />

                {/* Add Item Sheet */}
                <BottomSheetModal
                  ref={sheetRef}
                  index={0}
                  enableDynamicSizing={false}
                  snapPoints={["95%"]}
                  keyboardBehavior="interactive"
                  android_keyboardInputMode="adjustResize"
                  enablePanDownToClose
                  detached={isDesktop}
                  bottomInset={isDesktop ? 60 : 0}
                  style={
                    isDesktop
                      ? { marginHorizontal: Math.max(0, (windowWidth - 600) / 2) }
                      : undefined
                  }
                  backdropComponent={(props) => (
                    <BottomSheetBackdrop
                      {...props}
                      disappearsOnIndex={-1}
                      appearsOnIndex={0}
                      opacity={0.5}
                    />
                  )}
                  backgroundStyle={{ backgroundColor: theme.colors.background }}
                  handleIndicatorStyle={{ backgroundColor: theme.colors.muted }}
                >
                  <BottomSheetScrollView
                    contentContainerStyle={{
                      padding: theme.spacing.m,
                      alignItems: "center",
                      paddingBottom: 40,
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

                      <Box marginBottom="m">
                        <Text variant="bodySemiBold" marginBottom="s" fontSize={13}>
                          Title
                        </Text>
                        <Box
                          borderWidth={1}
                          borderColor="muted"
                          borderRadius="m"
                          backgroundColor="input"
                          paddingHorizontal="m"
                          height={48}
                          justifyContent="center"
                        >
                          <InputComponent
                            placeholder="e.g. Vintage Denim Jacket"
                            placeholderTextColor={theme.colors.mutedForeground}
                            autoCapitalize="none"
                            autoCorrect={false}
                            value={title}
                            onChangeText={setTitle}
                            style={{
                              flex: 1,
                              fontSize: 16,
                              paddingVertical: 0,
                              includeFontPadding: false,
                              textAlignVertical: "center",
                              color: theme.colors.foreground,
                              fontFamily: "Poppins_500Medium",
                            }}
                          />
                        </Box>
                      </Box>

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
                                onPress={() => setNewCategory(cat)}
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
                        onPress={() =>
                          addMutation.mutate({
                            image: selectedImage,
                            title: title,
                            category: newCategory,
                          })
                        }
                        isLoading={addMutation.isPending}
                        block
                      />
                    </Box>
                  </BottomSheetScrollView>
                </BottomSheetModal>
              </Box>
            </>
          )}
        </Await>
      </DesktopContainer>
    </SafeAreaView>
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
