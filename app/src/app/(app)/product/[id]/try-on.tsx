import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  TouchableOpacity,
  StyleSheet,
  Platform,
  useWindowDimensions,
  Animated,
  ScrollView,
  View,
  Modal,
  Pressable,
} from "react-native";
import { showAlert } from "@/components/ui/alert";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as MediaLibrary from "expo-media-library";
import { useSafeAreaInsets, SafeAreaView } from "react-native-safe-area-context";
import { AxiosError } from "axios";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import http from "@/utils/http";
import { Paywall } from "@/components/ui/paywall";
import { Button } from "@/components/ui/button";

export default function VisualTryOn() {
  const theme = useTheme<Theme>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{
    productImage?: string;
    fit?: string;
    fabric?: string;
  }>();
  const isDesktop = width >= 768;

  const [selected, setSelected] = useState<string | null>(null);
  const [isGenerating, setGenerating] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);

  // web crop state
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [cropPixels, setCropPixels] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const loopRef = useRef<Animated.CompositeAnimation | null>(null);

  const onCropComplete = useCallback(
    (_: unknown, croppedAreaPixels: { x: number; y: number; width: number; height: number }) => {
      setCropPixels(croppedAreaPixels);
    },
    [],
  );

  const getCroppedImg = async (imageSrc: string, pixelCrop: typeof cropPixels) => {
    if (!pixelCrop) return null;
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    const loaded: HTMLImageElement = await new Promise((resolve, reject) => {
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = imageSrc;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(
      loaded,
      pixelCrop.x,
      pixelCrop.y,
      pixelCrop.width,
      pixelCrop.height,
      0,
      0,
      512,
      512,
    );
    return canvas.toDataURL("image/jpeg", 0.9);
  };

  const handleDownload = async () => {
    if (!result) return;
    try {
      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.href = result;
        link.download = `try-on-${Date.now()}.png`;
        link.click();
        return;
      }
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        showAlert("Permission needed", "Allow storage access to save the image.");
        return;
      }
      const base64 = result.replace(/^data:image\/\w+;base64,/, "");
      const file = new File(Paths.cache, `try-on-${Date.now()}.png`);
      file.write(base64);
      await MediaLibrary.saveToLibraryAsync(file.uri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showAlert("Saved", "Image saved to your gallery!");
    } catch {
      showAlert("Error", "Failed to save image");
    }
  };

  const handleShare = async () => {
    if (!result) return;
    try {
      if (Platform.OS === "web") {
        if (!navigator.share) {
          showAlert("Unsupported", "Your browser does not support sharing.");
          return;
        }
        const blob = await fetch(result).then((r) => r.blob());
        await navigator.share({
          files: [new window.File([blob], "try-on.png", { type: "image/png" })],
          title: "Look what Tokio did",
        });
        return;
      }
      const base64 = result.replace(/^data:image\/\w+;base64,/, "");
      const file = new File(Paths.cache, "try-on-share.png");
      file.write(base64);
      await Sharing.shareAsync(file.uri);
    } catch {
      showAlert("Error", "Failed to share image");
    }
  };

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  useEffect(() => {
    if (isGenerating) {
      loopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.06, duration: 900, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
        ]),
      );
      loopRef.current.start();
    } else {
      loopRef.current?.stop();
      Animated.timing(pulseAnim, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    }
    return () => loopRef.current?.stop();
  }, [isGenerating]);

  const pick = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      showAlert("Permission needed", "Allow photo access to select your image.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: Platform.OS !== "web",
      aspect: Platform.OS !== "web" ? [1, 1] : undefined,
      quality: 0.8,
    });
    if (!res.canceled && res.assets[0]) {
      if (Platform.OS === "web") {
        setCropSrc(res.assets[0].uri);
        setCrop({ x: 0, y: 0 });
        setZoom(1);
      } else {
        setSelected(res.assets[0].uri);
        setResult(null);
      }
    }
  };

  const handleCropConfirm = async () => {
    if (!cropSrc || !cropPixels) return;
    const cropped = await getCroppedImg(cropSrc, cropPixels);
    if (cropped) {
      setSelected(cropped);
      setResult(null);
    }
    setCropSrc(null);
  };

  const generate = async () => {
    if (!selected) return showAlert("Select a photo first");
    const productImage = params.productImage;
    if (!productImage) return showAlert("No product image");

    setGenerating(true);
    try {
      const fd = new FormData();
      if (Platform.OS === "web") {
        const blob = await fetch(selected).then((r) => r.blob());
        fd.append("user_image", blob, blob.type === "image/png" ? "user.png" : "user.jpg");
      } else {
        const name = selected.split("/").pop() || "user.jpg";
        fd.append("user_image", {
          uri: selected,
          name: /\.(jpg|jpeg|png|webp)$/i.test(name) ? name : `${name}.jpg`,
          type: "image/jpeg",
        } as unknown as Blob);
      }
      fd.append("product_image_url", productImage);
      if (params.fit) fd.append("fit", params.fit);
      if (params.fabric) fd.append("fabric", params.fabric);
      fd.append("width", "512");
      fd.append("height", "512");

      const res = await http.post("/api/tryon", fd, { timeout: 120_000 });
      setResult(`data:image/png;base64,${res.data.image}`);
      if (typeof res.data.remaining === "number") setRemaining(res.data.remaining);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      if (err instanceof AxiosError) {
        if (err.response?.status === 429) setShowPaywall(true);
        else showAlert("Try-On Failed", err.response?.data?.error ?? "Something went wrong");
      } else {
        showAlert("Try-On Failed", "Network error. Please try again.");
      }
    } finally {
      setGenerating(false);
    }
  };

  const displayUri = result ?? (params.productImage as string | undefined);
  const c = theme.colors;

  const GeneratingOverlay = () => (
    <Box flex={1} alignItems="center" justifyContent="center" gap="l">
      <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
        <View style={[styles.orbRing, { borderColor: c.muted }]}>
          <View style={[styles.orbInner, { backgroundColor: c.accent }]}>
            <MaterialCommunityIcons name="auto-fix" size={40} color={c.primary} />
          </View>
        </View>
      </Animated.View>
      <Box alignItems="center" gap="xs">
        <Text variant="bodyBold" letterSpacing={2} fontSize={13} textTransform="uppercase">
          Styling your look
        </Text>
        <Text variant="caption" color="mutedForeground" textAlign="center" fontSize={12}>
          Fitting the garment to your body shape…
        </Text>
      </Box>
    </Box>
  );

  const PhotoPicker = ({ compact = false }: { compact?: boolean }) => {
    if (selected) {
      return (
        <Box flexDirection="row" alignItems="center" gap="m">
          <View style={styles.thumbOuter}>
            <Image
              source={{ uri: selected }}
              style={compact ? styles.thumbCompact : styles.thumbFull}
              contentFit="cover"
            />
            <TouchableOpacity
              onPress={pick}
              style={[styles.thumbEdit, { backgroundColor: c.card, borderColor: c.muted }]}
            >
              <MaterialIcons name="edit" size={12} color={c.primary} />
            </TouchableOpacity>
          </View>
          <Box flex={1} gap="xs">
            <Box flexDirection="row" alignItems="center" gap="xs">
              <View style={[styles.dot, { backgroundColor: result ? c.primary : c.green }]} />
              <Text variant="captionBold" fontSize={12}>
                {result ? "Look ready" : "Photo ready"}
              </Text>
            </Box>
            <Text variant="caption" color="mutedForeground" fontSize={11}>
              {result ? "Your AI generation is complete." : "Tap the edit icon to swap your photo."}
            </Text>
          </Box>
        </Box>
      );
    }

    return (
      <TouchableOpacity onPress={pick} activeOpacity={0.75}>
        <Box
          backgroundColor="accent"
          borderRadius="m"
          borderWidth={1}
          borderColor="muted"
          borderStyle="dashed"
          paddingVertical="l"
          alignItems="center"
          gap="s"
        >
          <Box
            width={44}
            height={44}
            borderRadius="full"
            backgroundColor="card"
            alignItems="center"
            justifyContent="center"
          >
            <MaterialIcons name="add-a-photo" size={22} color={c.primary} />
          </Box>
          <Text variant="captionBold" color="primary" fontSize={12} letterSpacing={0.5}>
            Upload your photo
          </Text>
          <Text variant="caption" color="mutedForeground" fontSize={11}>
            Front-facing, good lighting works best
          </Text>
        </Box>
      </TouchableOpacity>
    );
  };

  // ─── Generate button ──────────────────────────────────────────────────────

  const GenerateButton = () => (
    <Box gap="s">
      <TouchableOpacity
        onPress={generate}
        disabled={isGenerating || !selected}
        activeOpacity={0.8}
        style={[
          styles.genBtn,
          {
            backgroundColor: !selected || isGenerating ? c.muted : c.primary,
            opacity: !selected || isGenerating ? 0.5 : 1,
            shadowColor: c.primary,
            shadowOpacity: !selected || isGenerating ? 0 : 0.3,
          },
        ]}
      >
        <Box flexDirection="row" alignItems="center" gap="s">
          <MaterialIcons
            name={isGenerating ? "hourglass-empty" : result ? "refresh" : "auto-fix-high"}
            size={18}
            color="white"
          />
          <Text variant="buttonLabel" letterSpacing={1.5} fontSize={13}>
            {isGenerating ? "GENERATING…" : result ? "REGENERATE LOOK" : "GENERATE LOOK"}
          </Text>
        </Box>
      </TouchableOpacity>
      <Text
        variant="caption"
        color="mutedForeground"
        fontSize={10}
        textAlign="center"
        style={{ opacity: 0.6 }}
      >
        AI generated · results may vary
      </Text>
    </Box>
  );

  const paywall = (
    <Paywall
      isVisible={showPaywall}
      onClose={() => setShowPaywall(false)}
      title="Try-On Limit Reached"
      description="You've used all your daily try-ons. Upgrade to Tokio Pro for unlimited virtual try-ons, or wait until tomorrow."
    />
  );

  const cropModal = Platform.OS === "web" && cropSrc && (
    <Modal visible animationType="fade" transparent>
      <View style={styles.cropOverlay}>
        <View style={[styles.cropContainer, { backgroundColor: c.background }]}>
          <View style={styles.cropHeader}>
            <Text variant="bodyBold" fontSize={16}>
              Crop Photo
            </Text>
            <TouchableOpacity onPress={() => setCropSrc(null)} hitSlop={10}>
              <MaterialIcons name="close" size={22} color={c.mutedForeground} />
            </TouchableOpacity>
          </View>
          <View style={styles.cropArea}>
            {React.createElement(require("react-easy-crop").default, {
              image: cropSrc,
              crop,
              zoom,
              aspect: 1,
              onCropChange: setCrop,
              onZoomChange: setZoom,
              onCropComplete,
              style: { containerStyle: { borderRadius: 0 } },
            })}
          </View>
          <Box padding="l" gap="s">
            <Button label="Confirm Crop" onPress={handleCropConfirm} block />
            <Button label="Cancel" variant="outline" onPress={() => setCropSrc(null)} block />
          </Box>
        </View>
      </View>
    </Modal>
  );

  if (!isDesktop) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={["top"]}>
        {/* Nav */}
        <Box
          flexDirection="row"
          alignItems="center"
          justifyContent="space-between"
          paddingHorizontal="m"
          paddingVertical="s"
        >
          <TouchableOpacity
            onPress={() => router.back()}
            hitSlop={12}
            style={[styles.navBtn, { backgroundColor: c.card, borderColor: c.muted }]}
          >
            <MaterialIcons name="arrow-back" size={20} color={c.foreground} />
          </TouchableOpacity>

          <Box flexDirection="row" alignItems="center" gap="xs">
            <MaterialIcons name="auto-awesome" size={14} color={c.primary} />
            <Text variant="bodyBold" letterSpacing={2} fontSize={12} textTransform="uppercase">
              Try-On Studio
            </Text>
          </Box>

          {remaining !== null ? (
            <Box backgroundColor="accent" px="s" py="xs" borderRadius="s">
              <Text variant="captionExtraBold" color="primary" fontSize={10}>
                {remaining} left
              </Text>
            </Box>
          ) : (
            <Box width={60} />
          )}
        </Box>

        {/* Preview */}
        <Box
          style={{ height: height * 0.46 }}
          marginHorizontal="m"
          borderRadius="m"
          overflow="hidden"
          backgroundColor="card"
          borderWidth={1}
          borderColor="muted"
        >
          {isGenerating ? (
            <GeneratingOverlay />
          ) : displayUri ? (
            <Image
              source={{ uri: displayUri }}
              style={{ width: "100%", height: "100%" }}
              contentFit="contain"
              transition={350}
            />
          ) : (
            <Box flex={1} alignItems="center" justifyContent="center" gap="m">
              <MaterialCommunityIcons name="hanger" size={52} color={c.muted} />
              <Text variant="caption" color="mutedForeground" textAlign="center" fontSize={12}>
                Your result will appear here
              </Text>
            </Box>
          )}

          {result && !isGenerating && (
            <Box style={styles.previewActions}>
              <TouchableOpacity
                onPress={handleDownload}
                style={[styles.actionBtn, { backgroundColor: c.card, borderColor: c.muted }]}
              >
                <MaterialIcons name="file-download" size={18} color={c.foreground} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleShare}
                style={[styles.actionBtn, { backgroundColor: c.card, borderColor: c.muted }]}
              >
                <MaterialIcons name="share" size={18} color={c.foreground} />
              </TouchableOpacity>
            </Box>
          )}
        </Box>

        {/* Controls drawer */}
        <Box
          flex={1}
          backgroundColor="card"
          marginTop="m"
          borderTopLeftRadius="xl"
          borderTopRightRadius="xl"
          borderWidth={1}
          borderColor="muted"
          padding="l"
          style={{ paddingBottom: insets.bottom + 16 }}
        >
          <View style={[styles.handle, { backgroundColor: c.muted }]} />
          <Box marginBottom="l">
            <PhotoPicker />
          </Box>
          <GenerateButton />
        </Box>

        {paywall}
        {cropModal}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={["top"]}>
      <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
        {/* Nav */}
        <Box
          flexDirection="row"
          alignItems="center"
          paddingHorizontal="l"
          paddingVertical="m"
          borderBottomWidth={1}
          borderColor="muted"
          gap="m"
        >
          <TouchableOpacity
            onPress={() => router.back()}
            style={[styles.navBtn, { backgroundColor: c.card, borderColor: c.muted }]}
          >
            <MaterialIcons name="arrow-back" size={18} color={c.foreground} />
          </TouchableOpacity>
          <Box flexDirection="row" alignItems="center" gap="xs" flex={1}>
            <MaterialIcons name="auto-awesome" size={14} color={c.primary} />
            <Text variant="bodyBold" letterSpacing={2} fontSize={12} textTransform="uppercase">
              Try-On Studio
            </Text>
          </Box>
          {remaining !== null && (
            <Box backgroundColor="accent" px="s" py="xs" borderRadius="s">
              <Text variant="captionExtraBold" color="primary" fontSize={11}>
                {remaining} try-ons left
              </Text>
            </Box>
          )}
        </Box>

        <Box flex={1} flexDirection="row">
          {/* Studio pane */}
          <Box flex={1} backgroundColor="background" padding="xl">
            {isGenerating ? (
              <GeneratingOverlay />
            ) : result ? (
              <Box flex={1} flexDirection="row" gap="l">
                <Box flex={1} style={[styles.desktopCard, { borderColor: c.muted }]}>
                  <View style={[styles.cardLabel, { backgroundColor: c.card }]}>
                    <Text
                      variant="captionBold"
                      fontSize={10}
                      letterSpacing={1}
                      color="mutedForeground"
                      textTransform="uppercase"
                    >
                      Product
                    </Text>
                  </View>
                  <Image
                    source={{ uri: params.productImage as string }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="contain"
                    transition={300}
                  />
                </Box>
                <Box flex={1} style={[styles.desktopCard, { borderColor: c.primary }]}>
                  <View style={[styles.cardLabel, { backgroundColor: c.accent }]}>
                    <Text
                      variant="captionBold"
                      fontSize={10}
                      letterSpacing={1}
                      color="primary"
                      textTransform="uppercase"
                    >
                      Try-On
                    </Text>
                  </View>
                  <Image
                    source={{ uri: result }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="contain"
                    transition={400}
                  />
                  <Box style={styles.previewActions}>
                    <TouchableOpacity
                      onPress={handleDownload}
                      style={[styles.actionBtn, { backgroundColor: c.card, borderColor: c.muted }]}
                    >
                      <MaterialIcons name="file-download" size={18} color={c.foreground} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={handleShare}
                      style={[styles.actionBtn, { backgroundColor: c.card, borderColor: c.muted }]}
                    >
                      <MaterialIcons name="share" size={18} color={c.foreground} />
                    </TouchableOpacity>
                  </Box>
                </Box>
              </Box>
            ) : (
              <Box flex={1} alignItems="center" justifyContent="center">
                <Box
                  style={[
                    styles.desktopCardSingle,
                    { borderColor: c.muted, backgroundColor: c.card },
                  ]}
                >
                  {displayUri ? (
                    <Image
                      source={{ uri: displayUri }}
                      style={{ width: "100%", height: "100%" }}
                      contentFit="contain"
                      transition={300}
                    />
                  ) : (
                    <Box flex={1} alignItems="center" justifyContent="center" gap="m">
                      <MaterialCommunityIcons name="hanger" size={72} color={c.muted} />
                      <Text variant="captionMedium" color="mutedForeground" textAlign="center">
                        Your try-on result will appear here
                      </Text>
                    </Box>
                  )}
                </Box>
              </Box>
            )}
          </Box>

          {/* Right control rail */}
          <Box
            width={300}
            backgroundColor="card"
            borderLeftWidth={1}
            borderColor="muted"
            padding="l"
            style={{ paddingBottom: insets.bottom + 24 }}
          >
            <ScrollView showsVerticalScrollIndicator={false}>
              <Box gap="xl">
                <Box gap="m">
                  <Box flexDirection="row" alignItems="center" gap="xs">
                    <View style={[styles.sectionDot, { backgroundColor: c.primary }]} />
                    <Text
                      variant="captionBold"
                      fontSize={11}
                      letterSpacing={1.5}
                      textTransform="uppercase"
                      color="mutedForeground"
                    >
                      Your Photo
                    </Text>
                  </Box>
                  <PhotoPicker compact />
                </Box>

                <View style={[styles.divider, { backgroundColor: c.muted }]} />

                <Box gap="m">
                  <Box flexDirection="row" alignItems="center" gap="xs">
                    <View style={[styles.sectionDot, { backgroundColor: c.primary }]} />
                    <Text
                      variant="captionBold"
                      fontSize={11}
                      letterSpacing={1.5}
                      textTransform="uppercase"
                      color="mutedForeground"
                    >
                      Generate
                    </Text>
                  </Box>
                  <GenerateButton />
                </Box>

                {/* Tips — secondary/yellow like Tokio Insight */}
                <Box
                  backgroundColor="card"
                  borderRadius="m"
                  padding="m"
                  gap="s"
                  borderWidth={1}
                  borderColor="muted"
                >
                  <Box flexDirection="row" alignItems="center" gap="s" marginBottom="xs">
                    <Box
                      width={28}
                      height={28}
                      borderRadius="full"
                      backgroundColor="secondary"
                      alignItems="center"
                      justifyContent="center"
                    >
                      <MaterialIcons name="lightbulb" size={14} color="black" />
                    </Box>
                    <Text
                      variant="captionBold"
                      fontSize={11}
                      color="secondary"
                      letterSpacing={0.5}
                      textTransform="uppercase"
                    >
                      Best Results
                    </Text>
                  </Box>
                  {[
                    "Front-facing pose",
                    "Good natural lighting",
                    "Plain background",
                    "Fitted clothing",
                  ].map((tip) => (
                    <Box key={tip} flexDirection="row" alignItems="center" gap="xs">
                      <MaterialIcons name="check" size={12} color={c.mutedForeground} />
                      <Text variant="caption" fontSize={12} color="mutedForeground">
                        {tip}
                      </Text>
                    </Box>
                  ))}
                </Box>
              </Box>
            </ScrollView>
          </Box>
        </Box>
      </Animated.View>

      {paywall}
      {cropModal}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 16,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  sectionDot: { width: 4, height: 4, borderRadius: 2 },
  divider: { height: 1 },
  thumbOuter: { position: "relative" },
  thumbFull: { width: 80, height: 106, borderRadius: 8 },
  thumbCompact: { width: 64, height: 84, borderRadius: 8 },
  thumbEdit: {
    position: "absolute",
    bottom: -6,
    right: -6,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  genBtn: {
    borderRadius: 8,
    paddingVertical: 15,
    alignItems: "center",
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 4,
  },
  previewActions: {
    position: "absolute",
    bottom: 12,
    right: 12,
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
  desktopCard: {
    flex: 1,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    position: "relative",
  },
  desktopCardSingle: {
    width: "55%",
    aspectRatio: 0.75,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
  },
  cardLabel: {
    position: "absolute",
    top: 10,
    left: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    zIndex: 1,
  },
  cropOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "center",
    alignItems: "center",
  },
  cropContainer: {
    width: "90%",
    maxWidth: 480,
    borderRadius: 16,
    overflow: "hidden",
  },
  cropHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
  },
  cropArea: {
    width: "100%",
    aspectRatio: 1,
    position: "relative",
  },
});
