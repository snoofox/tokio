import React, { useEffect } from "react";
import { Modal, TouchableOpacity, StyleSheet, Platform, StatusBar } from "react-native";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import * as Haptics from "expo-haptics";
import { File, Paths } from "expo-file-system";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { toast } from "@/libs/toast";
import { useLayout } from "@/hooks/use-layout";

export function TryOnViewer({
  image,
  title,
  onClose,
}: {
  image: string | null;
  title?: string;
  onClose: () => void;
}) {
  const theme = useTheme<Theme>();
  const { isDesktop } = useLayout();

  useEffect(() => {
    if (image) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [image]);

  if (!image) return null;

  const save = async () => {
    try {
      if (Platform.OS === "web") {
        const blob = await fetch(image).then((r) => r.blob());
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `try-on-${Date.now()}.png`;
        link.click();
        URL.revokeObjectURL(url);
        return;
      }
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        toast.error("Please allow storage access to save your image.");
        return;
      }
      const file = new File(Paths.cache, `try-on-${Date.now()}.png`);
      if (image.startsWith("http://") || image.startsWith("https://")) {
        await File.downloadFileAsync(image, file, { idempotent: true });
      } else {
        const base64 = image.replace(/^data:image\/\w+;base64,/, "");
        file.create({ intermediates: true, overwrite: true });
        file.write(base64, { encoding: "base64" });
      }
      await MediaLibrary.saveToLibraryAsync(file.uri);
      toast.success("Image saved to your gallery!");
    } catch {
      toast.error("Failed to save image");
    }
  };

  const share = async () => {
    try {
      if (Platform.OS === "web") {
        if (!navigator.share) {
          toast.error("Sharing isn't available on this device.");
          return;
        }
        const blob = await fetch(image).then((r) => r.blob());
        await navigator.share({
          files: [new window.File([blob], "try-on.png", { type: "image/png" })],
          title: "Look what tokio did",
        });
        return;
      }
      const file = new File(Paths.cache, `try-on-${Date.now()}.png`);
      if (image.startsWith("http://") || image.startsWith("https://")) {
        await File.downloadFileAsync(image, file, { idempotent: true });
      } else {
        const base64 = image.replace(/^data:image\/\w+;base64,/, "");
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

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <StatusBar hidden />
      <Box flex={1} backgroundColor="background" style={styles.root}>
        <Animated.View entering={FadeIn.duration(200)} style={StyleSheet.absoluteFill}>
          <Box
            flex={1}
            alignItems="center"
            justifyContent="center"
            padding="m"
            style={{ maxWidth: isDesktop ? 720 : undefined, width: "100%", alignSelf: "center" }}
          >
            <Box
              flexDirection="row"
              alignItems="center"
              justifyContent="space-between"
              width="100%"
              marginBottom="m"
            >
              <Box flex={1}>
                <Text variant="bodyBold" numberOfLines={1}>
                  {title ?? "Your try-on"}
                </Text>
                <Text variant="caption" color="mutedForeground">
                  AI visualization · fit and color may vary
                </Text>
              </Box>
              <TouchableOpacity onPress={onClose} testID="tryon-viewer-close">
                <Box
                  width={40}
                  height={40}
                  borderRadius="full"
                  backgroundColor="muted"
                  alignItems="center"
                  justifyContent="center"
                >
                  <MaterialIcons name="close" size={22} color={theme.colors.foreground} />
                </Box>
              </TouchableOpacity>
            </Box>

            <Animated.View entering={ZoomIn.springify().damping(20)} style={styles.imageWrap}>
              <Image
                source={{ uri: image }}
                style={{ width: "100%", height: "100%" }}
                contentFit="contain"
                transition={300}
              />
            </Animated.View>

            <Box flexDirection="row" gap="m" marginTop="m">
              <TouchableOpacity onPress={save} testID="tryon-viewer-save">
                <Box
                  flexDirection="row"
                  alignItems="center"
                  gap="s"
                  backgroundColor="primary"
                  borderRadius="m"
                  paddingHorizontal="l"
                  paddingVertical="m"
                >
                  <MaterialIcons
                    name="file-download"
                    size={18}
                    color={theme.colors.primaryForeground}
                  />
                  <Text variant="captionBold" color="primaryForeground">
                    Save
                  </Text>
                </Box>
              </TouchableOpacity>
              <TouchableOpacity onPress={share} testID="tryon-viewer-share">
                <Box
                  flexDirection="row"
                  alignItems="center"
                  gap="s"
                  borderWidth={1}
                  borderColor="muted"
                  borderRadius="m"
                  paddingHorizontal="l"
                  paddingVertical="m"
                >
                  <MaterialIcons name="share" size={18} color={theme.colors.foreground} />
                  <Text variant="captionBold">Share</Text>
                </Box>
              </TouchableOpacity>
            </Box>
          </Box>
        </Animated.View>
      </Box>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { justifyContent: "center" },
  imageWrap: {
    width: "100%",
    aspectRatio: 3 / 4,
    maxHeight: "70%",
    borderRadius: 16,
    overflow: "hidden",
  },
});
