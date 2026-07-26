import React, { useState, useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { TouchableOpacity, StyleSheet, Platform, Animated, ScrollView, View } from "react-native";
import { useLayout } from "@/hooks/use-layout";
import { useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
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
import { isAxiosError, AxiosError } from "axios";
import { Theme } from "@/theme";
import { toast } from "@/libs/toast";
import http from "@/libs/http";

type GeneratingOverlayProps = {
  pulseAnim: Animated.Value;
  muted: string;
  accent: string;
  primary: string;
};

function GeneratingOverlay({ pulseAnim, muted, accent, primary }: GeneratingOverlayProps) {
  return (
    <Box flex={1} alignItems="center" justifyContent="center" gap="l">
      <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
        <View style={[styles.orbRing, { borderColor: muted }]}>
          <View style={[styles.orbInner, { backgroundColor: accent }]}>
            <MaterialCommunityIcons name="auto-fix" size={40} color={primary} />
          </View>
        </View>
      </Animated.View>
      <Box alignItems="center" gap="xs">
        <Text variant="bodyBold" letterSpacing={2} fontSize={13} textTransform="uppercase">
          Styling your look
        </Text>
        <Text variant="caption" color="mutedForeground" textAlign="center" fontSize={12}>
          Fitting the item to you…
        </Text>
      </Box>
    </Box>
  );
}

type PhotoPickerProps = {
  compact?: boolean;
  selected: string | null;
  result: string | null;
  pick: () => void;
  primary: string;
  card: string;
  muted: string;
  green: string;
};

function PhotoPicker({
  compact = false,
  selected,
  result,
  pick,
  primary,
  card,
  muted,
  green,
}: PhotoPickerProps) {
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
            style={[styles.thumbEdit, { backgroundColor: card, borderColor: muted }]}
          >
            <MaterialIcons name="edit" size={12} color={primary} />
          </TouchableOpacity>
        </View>
        <Box flex={1} gap="xs">
          <Box flexDirection="row" alignItems="center" gap="xs">
            <View style={[styles.dot, { backgroundColor: result ? primary : green }]} />
            <Text variant="captionBold" fontSize={12}>
              {result ? "Look ready" : "Photo ready"}
            </Text>
          </Box>
          <Text variant="caption" color="mutedForeground" fontSize={11}>
            {result ? "Your result is ready." : "Tap the pencil to change your photo."}
          </Text>
        </Box>
      </Box>
    );
  }

  return (
    <TouchableOpacity onPress={pick} activeOpacity={0.75}>
      <Box
        flexDirection="row"
        alignItems="center"
        gap="m"
        backgroundColor="accent"
        borderRadius="m"
        borderWidth={1}
        borderColor="muted"
        borderStyle="dashed"
        padding="m"
      >
        <Box
          width={64}
          height={84}
          borderRadius="s"
          backgroundColor="card"
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons name="add-a-photo" size={22} color={primary} />
        </Box>
        <Box flex={1} gap="xs">
          <Text variant="captionBold" color="primary" fontSize={12} letterSpacing={0.5}>
            Upload your photo
          </Text>
          <Text variant="caption" color="mutedForeground" fontSize={11}>
            Front-facing, good lighting works best
          </Text>
        </Box>
      </Box>
    </TouchableOpacity>
  );
}

type GenerateButtonProps = {
  generate: () => void;
  isGenerating: boolean;
  selected: string | null;
  result: string | null;
  muted: string;
  primary: string;
};

function GenerateButton({ generate, isGenerating, selected, result }: GenerateButtonProps) {
  const theme = useTheme<Theme>();
  return (
    <Box gap="s">
      <Button
        onPress={generate}
        disabled={!selected || isGenerating}
        isLoading={isGenerating}
        block
        label={result ? "REGENERATE LOOK" : "GENERATE LOOK"}
        leftIcon={
          !isGenerating && (
            <MaterialIcons
              name={result ? "refresh" : "auto-fix-high"}
              size={18}
              color={theme.colors.primaryForeground}
            />
          )
        }
      />
      <Text
        variant="caption"
        color="mutedForeground"
        fontSize={10}
        textAlign="center"
        style={{ opacity: 0.6 }}
      >
        AI-generated · for inspiration only
      </Text>
    </Box>
  );
}

function getUniqueFilename(): string {
  return `try-on-${Date.now()}.png`;
}

export default function VisualTryOn() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const { isDesktop } = useLayout();
  const params = useLocalSearchParams<{
    id?: string;
    productImage?: string;
  }>();

  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);

  const [pulseAnim] = useState(() => new Animated.Value(1));
  const [fadeAnim] = useState(() => new Animated.Value(0));
  const loopRef = useRef<Animated.CompositeAnimation | null>(null);

  const generateMutation = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error("Select a photo first");
      if (!params.id) throw new Error("Product ID is missing");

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
      fd.append("product_id", params.id);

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
        const axiosErr = err as AxiosError<{ error: string }>;
        toast.error(axiosErr.response?.data?.error || "Something went wrong");
      } else {
        toast.error(err.message);
      }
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
        await file.create({ intermediates: true, overwrite: true });
        await file.write(base64, { encoding: "base64" });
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
          title: "Look what Tokio did",
        });
        return;
      }
      const file = new File(Paths.cache, getUniqueFilename());
      if (result.startsWith("http://") || result.startsWith("https://")) {
        await File.downloadFileAsync(result, file, { idempotent: true });
      } else {
        const base64 = result.replace(/^data:image\/\w+;base64,/, "");
        await file.create({ intermediates: true, overwrite: true });
        await file.write(base64, { encoding: "base64" });
      }
      await Sharing.shareAsync(file.uri);
    } catch (err) {
      if (err instanceof Error && (err.message.includes("cancel") || err.name === "AbortError"))
        return;
      toast.error("Failed to share image");
    }
  };

  useEffect(() => {
    if (isDesktop) {
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }).start();
    }
  }, [fadeAnim, isDesktop]);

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
      quality: 0.8,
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

  const displayUri = result ?? (params.productImage as string | undefined);
  const c = theme.colors;

  if (!isDesktop) {
    return (
      <Box flex={1} backgroundColor="background">
        <ScreenHeader showBackButton title="Try-On Studio" />
        <Box flex={1} marginHorizontal="m" marginTop="xs" overflow="hidden" backgroundColor="card">
          {isGenerating ? (
            <GeneratingOverlay
              pulseAnim={pulseAnim}
              muted={c.muted}
              accent={c.accent}
              primary={c.primary}
            />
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
        <Box
          style={{ paddingBottom: insets.bottom + 16 }}
          backgroundColor="card"
          borderTopLeftRadius="xl"
          borderTopRightRadius="xl"
          paddingHorizontal="m"
          paddingTop="l"
        >
          <Box marginBottom="l">
            <PhotoPicker
              selected={selected}
              result={result}
              pick={pick}
              primary={c.primary}
              card={c.card}
              muted={c.muted}
              green={c.green}
            />
          </Box>
          <GenerateButton
            generate={generate}
            isGenerating={isGenerating}
            selected={selected}
            result={result}
            muted={c.muted}
            primary={c.primary}
          />
        </Box>
      </Box>
    );
  }

  return (
    <Box flex={1} backgroundColor="background">
      <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
        <ScreenHeader showBackButton title="Try-On Studio" />
        <Box flex={1} flexDirection="row">
          <Box flex={1} backgroundColor="background" padding="xl">
            {isGenerating ? (
              <GeneratingOverlay
                pulseAnim={pulseAnim}
                muted={c.muted}
                accent={c.accent}
                primary={c.primary}
              />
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
          <Box
            width={380}
            backgroundColor="card"
            borderLeftWidth={1}
            borderColor="muted"
            padding="xl"
            style={{ paddingBottom: insets.bottom + 24 }}
          >
            <ScrollView showsVerticalScrollIndicator={false}>
              <Box gap="xl">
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
                      <MaterialIcons
                        name="lightbulb"
                        size={14}
                        color={theme.colors.secondaryForeground}
                      />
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
                  <PhotoPicker
                    selected={selected}
                    result={result}
                    pick={pick}
                    primary={c.primary}
                    card={c.card}
                    muted={c.muted}
                    green={c.green}
                  />
                </Box>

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
                  <GenerateButton
                    generate={generate}
                    isGenerating={isGenerating}
                    selected={selected}
                    result={result}
                    muted={c.muted}
                    primary={c.primary}
                  />
                </Box>
              </Box>
            </ScrollView>
          </Box>
        </Box>
      </Animated.View>
    </Box>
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
});
