import React, { useState, memo, useCallback } from "react";
import {
  TouchableOpacity,
  TextInput,
  Image,
  ScrollView,
  Alert,
  Platform,
  View,
  StyleSheet,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import * as Haptics from "expo-haptics";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import StarRating from "@/components/review-stars";
import http from "@/utils/http";

interface ReviewFormProps {
  productId: string;
  onSubmit: () => void;
  onCancel?: () => void;
}

const MAX_IMAGES = 4;

const LABELS = ["", "Poor", "Fair", "Good", "Very Good", "Excellent"];

const ReviewForm = memo(({ productId, onSubmit, onCancel }: ReviewFormProps) => {
  const theme = useTheme<Theme>();
  const c = theme.colors;
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const pickImage = useCallback(async () => {
    if (images.length >= MAX_IMAGES) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow photo access to upload review images.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    setUploading(true);
    try {
      const form = new FormData();
      const ext = asset.uri.split(".").pop()?.toLowerCase() || "jpg";
      const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
      if (Platform.OS === "web") {
        const blob = await fetch(asset.uri).then((r) => r.blob());
        form.append("image", blob, `review.${ext}`);
      } else {
        form.append("image", { uri: asset.uri, name: `review.${ext}`, type: mime } as never);
      }
      const res = await http.post("/auth/upload", form);
      setImages((prev) => [...prev, res.data.path]);
    } catch {
      Alert.alert("Upload failed", "Could not upload image. Try again.");
    } finally {
      setUploading(false);
    }
  }, [images.length]);

  const removeImage = useCallback((idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const handleSubmit = useCallback(async () => {
    if (rating === 0) {
      Alert.alert("Rating required", "Select a star rating before submitting.");
      return;
    }
    setSubmitting(true);
    try {
      await http.post("/review", { product_id: productId, rating, text, images });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSubmit();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Failed to submit review";
      Alert.alert("Error", msg);
    } finally {
      setSubmitting(false);
    }
  }, [rating, text, images, productId, onSubmit]);

  const canSubmit = rating > 0 && !submitting;

  return (
    <Box paddingHorizontal="l" paddingBottom="l">
      <Box>
        {/* Header */}
        <Box
          paddingVertical="m"
          flexDirection="row"
          alignItems="center"
          justifyContent="space-between"
        >
          <Box flexDirection="row" alignItems="center" gap="s">
            <MaterialIcons name="rate-review" size={16} color={c.primary} />
            <Text
              variant="bodyBold"
              fontSize={13}
              letterSpacing={0.5}
              textTransform="uppercase"
              color="primary"
            >
              Your Review
            </Text>
          </Box>
          {onCancel && (
            <TouchableOpacity onPress={onCancel} hitSlop={8}>
              <MaterialIcons name="close" size={18} color={c.mutedForeground} />
            </TouchableOpacity>
          )}
        </Box>

        <Box gap="l">
          {/* Star rating row */}
          <Box alignItems="center" gap="s">
            <StarRating rating={rating} onRate={setRating} size={38} />
            <Text
              variant="captionBold"
              fontSize={12}
              letterSpacing={0.5}
              color={rating > 0 ? "primary" : "mutedForeground"}
            >
              {rating === 0 ? "TAP TO RATE" : LABELS[rating].toUpperCase()}
            </Text>
          </Box>

          {/* Text input */}
          <Box
            backgroundColor="card"
            borderRadius="m"
            borderWidth={1}
            borderColor="border"
            overflow="hidden"
          >
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              placeholder="Share your experience with this product…"
              placeholderTextColor={c.mutedForeground}
              style={{
                color: c.foreground,
                fontSize: 14,
                paddingHorizontal: 14,
                paddingTop: 12,
                paddingBottom: 12,
                minHeight: 96,
                maxHeight: 180,
                fontFamily: "Poppins_400Regular",
                textAlignVertical: "top",
              }}
            />
          </Box>

          {/* Photos */}
          <Box gap="s">
            <Box flexDirection="row" alignItems="center" justifyContent="space-between">
              <Text
                variant="captionBold"
                fontSize={11}
                letterSpacing={1}
                textTransform="uppercase"
                color="mutedForeground"
              >
                Photos
              </Text>
              <Text variant="caption" fontSize={11} color="mutedForeground">
                {images.length}/{MAX_IMAGES}
              </Text>
            </Box>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Box flexDirection="row" gap="s">
                {images.map((url, idx) => (
                  <Box key={idx} position="relative">
                    <Image source={{ uri: url }} style={styles.thumb} resizeMode="cover" />
                    <TouchableOpacity
                      onPress={() => removeImage(idx)}
                      style={[styles.removeBtn, { backgroundColor: c.destructive }]}
                    >
                      <MaterialIcons name="close" size={10} color="white" />
                    </TouchableOpacity>
                  </Box>
                ))}
                {images.length < MAX_IMAGES && (
                  <TouchableOpacity onPress={pickImage} disabled={uploading} activeOpacity={0.7}>
                    <View
                      style={[styles.addThumb, { borderColor: c.border, backgroundColor: c.muted }]}
                    >
                      <MaterialIcons
                        name={uploading ? "hourglass-empty" : "add-photo-alternate"}
                        size={20}
                        color={uploading ? c.primary : c.mutedForeground}
                      />
                    </View>
                  </TouchableOpacity>
                )}
              </Box>
            </ScrollView>
          </Box>

          {/* Submit */}
          <TouchableOpacity onPress={handleSubmit} disabled={!canSubmit} activeOpacity={0.8}>
            <Box
              padding="m"
              borderRadius="m"
              backgroundColor={canSubmit ? "primary" : "muted"}
              alignItems="center"
              style={{ opacity: canSubmit ? 1 : 0.5 }}
            >
              <Text
                variant="buttonLabel"
                fontSize={13}
                letterSpacing={1}
                color={canSubmit ? "primaryForeground" : "mutedForeground"}
              >
                {submitting ? "SUBMITTING…" : "SUBMIT REVIEW"}
              </Text>
            </Box>
          </TouchableOpacity>
        </Box>
      </Box>
    </Box>
  );
});

ReviewForm.displayName = "ReviewForm";
export default ReviewForm;

const styles = StyleSheet.create({
  divider: { height: 1 },
  thumb: { width: 72, height: 72, borderRadius: 10 },
  removeBtn: {
    position: "absolute",
    top: -5,
    right: -5,
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: "center",
    alignItems: "center",
  },
  addThumb: {
    width: 72,
    height: 72,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: "dashed",
    justifyContent: "center",
    alignItems: "center",
  },
});
