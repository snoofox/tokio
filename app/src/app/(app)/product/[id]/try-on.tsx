import React, { useState, useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { TouchableOpacity, StyleSheet, Platform, Animated, ScrollView, View } from "react-native";
import { useLayout } from "@/hooks/use-layout";
import { useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as MediaLibrary from "expo-media-library";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ScreenHeader } from "@/components/ui/header";
import { DesktopContainer } from "@/components/ui/container";
import { isAxiosError } from "axios";
import { Theme } from "@/theme";
import { toast } from "@/libs/toast";
import { toMsg } from "@/libs/error";
import { optImg } from "@/utils/image";

import http from "@/libs/http";

type GeneratingOverlayProps = {
  pulseAnim: Animated.Value;
  selected: string | null;
  background: string;
  muted: string;
  accent: string;
  primary: string;
};

function GeneratingOverlay({
  pulseAnim,
  selected,
  background,
  muted,
  accent,
  primary,
}: GeneratingOverlayProps) {
  const haloScale = pulseAnim.interpolate({
    inputRange: [1, 1.06],
    outputRange: [1, 1.22],
  });
  const haloOpacity = pulseAnim.interpolate({
    inputRange: [1, 1.06],
    outputRange: [0.55, 0.05],
  });

  return (
    <Box flex={1} alignItems="center" justifyContent="center" gap="l" overflow="hidden">
      {selected && (
        <Image
          source={{ uri: selected }}
          style={styles.generatingPhoto}
          contentFit="contain"
          transition={0}
        />
      )}
      <View style={[styles.loaderScrim, { backgroundColor: background + "D9" }]} />
      <Box alignItems="center" gap="l">
        <View style={styles.loader}>
          <Animated.View
            style={[
              styles.loaderHalo,
              { borderColor: primary, opacity: haloOpacity, transform: [{ scale: haloScale }] },
            ]}
          />
          <View style={[styles.orbRing, { borderColor: muted }]}>
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <View style={[styles.orbInner, { backgroundColor: accent }]}>
                <MaterialCommunityIcons name="auto-fix" size={40} color={primary} />
              </View>
            </Animated.View>
          </View>
        </View>
        <Box alignItems="center" gap="xs">
          <Text variant="bodyBold" letterSpacing={2} fontSize={13} textTransform="uppercase">
            Creating your look
          </Text>
          <Text variant="caption" color="mutedForeground" textAlign="center" fontSize={12}>
            Fitting this piece to your photo
          </Text>
        </Box>
      </Box>
    </Box>
  );
}

function getUniqueFilename(): string {
  return `try-on-${Date.now()}.png`;
}

export default function VisualTryOn() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const { isDesktop, height: windowHeight } = useLayout();
  const params = useLocalSearchParams<{
    id?: string;
    productId?: string;
    productImage?: string;
    productTitle?: string;
    fit?: string;
    fabric?: string;
  }>();

  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);

  const [pulseAnim] = useState(() => new Animated.Value(1));
  const [fadeAnim] = useState(() => new Animated.Value(0));
  const loopRef = useRef<Animated.CompositeAnimation | null>(null);

  const generateMutation = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error("Select a photo first");
      const productId = params.id ?? params.productId;
      if (!productId) throw new Error("Product ID is missing");

      const fd = new FormData();
      if (Platform.OS === "web") {
        const blob = await fetch(selected).then((r) => r.blob());
        fd.append("user_image", blob, "user.jpg");
      } else {
        const name = selected.split("/").pop() || "user.jpg";
        const match = /\.(png|webp)$/i.exec(name);
        const type = match ? `image/${match[1].toLowerCase()}` : "image/jpeg";
        fd.append("user_image", {
          uri: selected,
          name: /\.(jpg|jpeg|png|webp)$/i.test(name) ? name : `${name}.jpg`,
          type,
        } as unknown as Blob);
      }
      fd.append("product_id", productId);

      const { data } = await http.post<{ image: string }>("/api/tryon", fd, {
        timeout: 300_000,
      });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/credits"] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    onError: (err) => {
      if (isAxiosError(err)) {
        if (err.response?.status === 402) return;
        if (!err.response) {
          toast.error("Network error or request timed out. Please try again.");
          return;
        }
      }
      toast.error(toMsg(err));
    },
  });

  const handleDownload = async () => {
    if (!result) return;
    try {
      if (Platform.OS === "web") {
        const blob = await fetch(result).then((r) => r.blob());
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = getUniqueFilename();
        link.click();
        URL.revokeObjectURL(url);
        return;
      }
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        toast.error("Please allow storage access to save your image.");
        return;
      }
      const file = new File(Paths.cache, getUniqueFilename());
      if (result.startsWith("http://") || result.startsWith("https://")) {
        await File.downloadFileAsync(result, file, { idempotent: true });
      } else {
        const base64 = result.replace(/^data:image\/\w+;base64,/, "");
        file.create({ intermediates: true, overwrite: true });
        file.write(base64, { encoding: "base64" });
      }
      await MediaLibrary.saveToLibraryAsync(file.uri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success("Image saved to your gallery!");
    } catch (err) {
      if (err instanceof Error && (err.message.includes("cancel") || err.name === "AbortError"))
        return;
      toast.error("Failed to save image");
    }
  };

  const handleShare = async () => {
    if (!result) return;
    try {
      if (Platform.OS === "web") {
        if (!navigator.share) {
          toast.error("Sharing isn't available on this device.");
          return;
        }
        const blob = await fetch(result).then((r) => r.blob());
        await navigator.share({
          files: [new window.File([blob], "try-on.png", { type: "image/png" })],
          title: "Look what tokio did",
        });
        return;
      }
      const file = new File(Paths.cache, getUniqueFilename());
      if (result.startsWith("http://") || result.startsWith("https://")) {
        await File.downloadFileAsync(result, file, { idempotent: true });
      } else {
        const base64 = result.replace(/^data:image\/\w+;base64,/, "");
        file.create({ intermediates: true, overwrite: true });
        file.write(base64, { encoding: "base64" });
      }
      await Sharing.shareAsync(file.uri);
    } catch (err) {
      if (err instanceof Error && (err.message.includes("cancel") || err.name === "AbortError"))
        return;
      toast.error("Failed to share image");
    }
  };

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  useEffect(() => {
    if (generateMutation.isPending) {
      loopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.06,
            duration: 900,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 900,
            useNativeDriver: true,
          }),
        ]),
      );
      loopRef.current.start();
    } else {
      loopRef.current?.stop();
      Animated.timing(pulseAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }).start();
    }
    return () => loopRef.current?.stop();
  }, [generateMutation.isPending, pulseAnim]);

  const pick = async () => {
    if (generateMutation.isPending) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      toast.error("Please allow photo access to continue.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (!res.canceled && res.assets[0]) {
      if (res.assets[0].fileSize && res.assets[0].fileSize > 10 * 1024 * 1024) {
        toast.error("Image too large (max 10MB)");
        return;
      }
      setSelected(res.assets[0].uri);
      generateMutation.reset();
    }
  };

  const generate = () => generateMutation.mutate();
  const isGenerating = generateMutation.isPending;
  const result = generateMutation.data?.image ?? null;

  const c = theme.colors;
  const previewHeight = isDesktop
    ? Math.min(820, Math.max(580, windowHeight * 0.78))
    : Math.max(400, windowHeight - insets.top - insets.bottom - 200);

  return (
    <Box flex={1} backgroundColor="background">
      <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
        <ScreenHeader showBackButton title="Try-On Studio" />
        <DesktopContainer maxWidth={1000}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: "center",
              paddingBottom: insets.bottom + 40,
            }}
          >
            <Box paddingHorizontal={isDesktop ? "none" : "m"} paddingTop={isDesktop ? "l" : "s"}>
              <Box width="100%" maxWidth={1000} alignSelf="center" gap="l">
                <Box
                  backgroundColor="card"
                  borderWidth={1}
                  borderColor="muted"
                  borderRadius="l"
                  overflow="hidden"
                >
                  <Box height={previewHeight} backgroundColor="card" style={styles.previewCanvas}>
                    <LinearGradient
                      colors={[c.primary + "14", c.card, c.secondary + "0D"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.stageGlow}
                    />
                    {isGenerating ? (
                      <GeneratingOverlay
                        pulseAnim={pulseAnim}
                        selected={selected}
                        background={c.background}
                        muted={c.muted}
                        accent={c.accent}
                        primary={c.primary}
                      />
                    ) : result ? (
                      <Image
                        source={{ uri: result }}
                        style={{ width: "100%", height: "100%" }}
                        contentFit="contain"
                        transition={350}
                      />
                    ) : selected ? (
                      <Image
                        source={{ uri: selected }}
                        style={{ width: "100%", height: "100%" }}
                        contentFit="contain"
                        transition={250}
                      />
                    ) : (
                      <TouchableOpacity
                        testID="choose-photo-btn"
                        onPress={pick}
                        activeOpacity={0.75}
                        style={{ flex: 1, width: "100%" }}
                      >
                        <Box
                          flex={1}
                          alignItems="center"
                          justifyContent="center"
                          gap="m"
                          padding="xl"
                        >
                          <Box
                            width={112}
                            height={112}
                            borderRadius="full"
                            backgroundColor="accent"
                            alignItems="center"
                            justifyContent="center"
                          >
                            <Box
                              width={82}
                              height={82}
                              borderRadius="full"
                              alignItems="center"
                              justifyContent="center"
                              style={{
                                backgroundColor: c.primary + "12",
                                borderWidth: 1,
                                borderColor: c.primary + "33",
                                borderStyle: "dashed",
                              }}
                            >
                              <MaterialIcons name="add-a-photo" size={36} color={c.primary} />
                            </Box>
                          </Box>
                          <Box alignItems="center" gap="xs">
                            <Text variant="bodyBold" fontSize={16}>
                              Choose your photo
                            </Text>
                            <Text
                              variant="caption"
                              color="mutedForeground"
                              textAlign="center"
                              fontSize={12}
                            >
                              Tap to upload · Front-facing in natural light works best
                            </Text>
                          </Box>
                        </Box>
                      </TouchableOpacity>
                    )}

                    <Box
                      style={[
                        styles.productReference,
                        {
                          backgroundColor: c.card + "F2",
                          borderColor: c.muted,
                          maxWidth: isDesktop ? 320 : "60%",
                        },
                      ]}
                    >
                      <Box
                        width={64}
                        height={80}
                        borderRadius="s"
                        backgroundColor="muted"
                        overflow="hidden"
                        alignItems="center"
                        justifyContent="center"
                      >
                        {params.productImage ? (
                          <Image
                            source={{ uri: optImg(params.productImage) }}
                            style={{ width: "100%", height: "100%" }}
                            contentFit="contain"
                          />
                        ) : (
                          <MaterialCommunityIcons
                            name="hanger"
                            size={18}
                            color={c.mutedForeground}
                          />
                        )}
                      </Box>
                      <Box flex={1} minWidth={0}>
                        <Text variant="bodySemiBold" fontSize={12} numberOfLines={2}>
                          {params.productTitle || "Selected product"}
                        </Text>
                        {(params.fit || params.fabric) && (
                          <Text
                            variant="caption"
                            color="mutedForeground"
                            fontSize={10}
                            marginTop="xs"
                            numberOfLines={1}
                          >
                            {[params.fit, params.fabric].filter(Boolean).join(" · ")}
                          </Text>
                        )}
                      </Box>
                    </Box>

                    {isDesktop && selected && !isGenerating && (
                      <Box style={styles.previewActions}>
                        <Box flexDirection="row" alignItems="center" gap="s">
                          <TouchableOpacity
                            onPress={pick}
                            accessibilityLabel="Change photo"
                            style={[
                              styles.actionBtn,
                              { backgroundColor: c.card, borderColor: c.muted },
                            ]}
                          >
                            <MaterialIcons name="add-a-photo" size={18} color={c.foreground} />
                          </TouchableOpacity>
                          {result && (
                            <>
                              <TouchableOpacity
                                onPress={handleDownload}
                                accessibilityLabel="Download image"
                                style={[
                                  styles.actionBtn,
                                  { backgroundColor: c.card, borderColor: c.muted },
                                ]}
                              >
                                <MaterialIcons
                                  name="file-download"
                                  size={18}
                                  color={c.foreground}
                                />
                              </TouchableOpacity>
                              <TouchableOpacity
                                onPress={handleShare}
                                accessibilityLabel="Share image"
                                style={[
                                  styles.actionBtn,
                                  { backgroundColor: c.card, borderColor: c.muted },
                                ]}
                              >
                                <MaterialIcons name="share" size={18} color={c.foreground} />
                              </TouchableOpacity>
                            </>
                          )}
                        </Box>
                        <Button
                          onPress={generate}
                          label={result ? "REGENERATE" : "GENERATE LOOK"}
                          leftIcon={
                            <MaterialIcons
                              name={result ? "refresh" : "auto-fix-high"}
                              size={18}
                              color={theme.colors.primaryForeground}
                            />
                          }
                        />
                      </Box>
                    )}

                    {!isDesktop && selected && !isGenerating && (
                      <Box style={styles.canvasIconActions}>
                        <TouchableOpacity
                          onPress={pick}
                          accessibilityLabel="Change photo"
                          style={[
                            styles.actionBtn,
                            { backgroundColor: c.card, borderColor: c.muted },
                          ]}
                        >
                          <MaterialIcons name="add-a-photo" size={18} color={c.foreground} />
                        </TouchableOpacity>
                        {result && (
                          <>
                            <TouchableOpacity
                              onPress={handleDownload}
                              accessibilityLabel="Download image"
                              style={[
                                styles.actionBtn,
                                { backgroundColor: c.card, borderColor: c.muted },
                              ]}
                            >
                              <MaterialIcons name="file-download" size={18} color={c.foreground} />
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={handleShare}
                              accessibilityLabel="Share image"
                              style={[
                                styles.actionBtn,
                                { backgroundColor: c.card, borderColor: c.muted },
                              ]}
                            >
                              <MaterialIcons name="share" size={18} color={c.foreground} />
                            </TouchableOpacity>
                          </>
                        )}
                      </Box>
                    )}
                  </Box>
                </Box>

                {!isDesktop && selected && !isGenerating && (
                  <Button
                    block
                    onPress={generate}
                    label={result ? "REGENERATE" : "GENERATE LOOK"}
                    leftIcon={
                      <MaterialIcons
                        name={result ? "refresh" : "auto-fix-high"}
                        size={18}
                        color={theme.colors.primaryForeground}
                      />
                    }
                  />
                )}

                <Text
                  variant="caption"
                  color="mutedForeground"
                  fontSize={11}
                  textAlign="center"
                  style={{ opacity: 0.6 }}
                >
                  AI-generated visualization for styling inspiration · Actual fit, drape, and color
                  may vary in person
                </Text>
              </Box>
            </Box>
          </ScrollView>
        </DesktopContainer>
      </Animated.View>
    </Box>
  );
}

const styles = StyleSheet.create({
  stageGlow: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  generatingPhoto: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.22,
  },
  loaderScrim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  loader: {
    width: 144,
    height: 144,
    alignItems: "center",
    justifyContent: "center",
  },
  loaderHalo: {
    position: "absolute",
    width: 144,
    height: 144,
    borderRadius: 72,
    borderWidth: 1,
  },
  orbRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  orbInner: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  previewCanvas: { position: "relative" },
  productReference: {
    position: "absolute",
    left: 16,
    bottom: 16,
    maxWidth: 320,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  previewActions: {
    position: "absolute",
    bottom: 16,
    right: 16,
    alignItems: "flex-end",
    gap: 8,
  },
  canvasIconActions: {
    position: "absolute",
    top: 12,
    right: 12,
    flexDirection: "row",
    gap: 8,
  },
  actionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
