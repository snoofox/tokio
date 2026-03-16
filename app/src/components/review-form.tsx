import React, { useState, memo, useCallback } from "react";
import { TouchableOpacity, TextInput, Image, ScrollView, Alert, Platform } from "react-native";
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

const ReviewForm = memo(({ productId, onSubmit, onCancel }: ReviewFormProps) => {
  const theme = useTheme<Theme>();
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
        const resp = await fetch(asset.uri);
        const blob = await resp.blob();
        form.append("image", blob, `review.${ext}`);
      } else {
        form.append("image", {
          uri: asset.uri,
          name: `review.${ext}`,
          type: mime,
        } as never);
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
      await http.post("/review", {
        product_id: productId,
        rating,
        text,
        images,
      });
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

  return (
    <Box paddingHorizontal="l" paddingBottom="l">
      <Box backgroundColor="card" borderRadius="l" padding="l">
        <Text variant="subheader" fontSize={18} marginBottom="m">
          Write a Review
        </Text>

        <Box alignItems="center" marginBottom="l">
          <StarRating rating={rating} onRate={setRating} size={36} />
          <Text variant="caption" color="mutedForeground" fontSize={13} marginTop="s">
            {rating === 0
              ? "Tap to rate"
              : rating === 1
                ? "Poor"
                : rating === 2
                  ? "Fair"
                  : rating === 3
                    ? "Good"
                    : rating === 4
                      ? "Very Good"
                      : "Excellent"}
          </Text>
        </Box>

        <Box backgroundColor="muted" borderRadius="m" marginBottom="m">
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            placeholder="Share your experience with this product..."
            placeholderTextColor={theme.colors.mutedForeground}
            style={{
              color: theme.colors.foreground,
              fontSize: 15,
              paddingHorizontal: 16,
              paddingVertical: 12,
              minHeight: 100,
              maxHeight: 200,
              fontFamily: "Poppins_500Medium",
              textAlignVertical: "top",
            }}
          />
        </Box>

        <Box marginBottom="l">
          <Box flexDirection="row" alignItems="center" gap="s" marginBottom="s">
            <MaterialIcons name="photo-camera" size={16} color={theme.colors.mutedForeground} />
            <Text variant="caption" color="mutedForeground" fontSize={12}>
              Add photos ({images.length}/{MAX_IMAGES})
            </Text>
          </Box>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Box flexDirection="row" gap="s">
              {images.map((url, idx) => (
                <Box key={idx} position="relative">
                  <Image
                    source={{ uri: url }}
                    style={{ width: 72, height: 72, borderRadius: 10 }}
                    resizeMode="cover"
                  />
                  <TouchableOpacity
                    onPress={() => removeImage(idx)}
                    style={{
                      position: "absolute",
                      top: -6,
                      right: -6,
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      backgroundColor: theme.colors.destructive,
                      justifyContent: "center",
                      alignItems: "center",
                    }}
                  >
                    <MaterialIcons name="close" size={12} color="white" />
                  </TouchableOpacity>
                </Box>
              ))}

              {images.length < MAX_IMAGES && (
                <TouchableOpacity onPress={pickImage} disabled={uploading}>
                  <Box
                    width={72}
                    height={72}
                    borderRadius="m"
                    justifyContent="center"
                    alignItems="center"
                    backgroundColor="muted"
                  >
                    <MaterialIcons
                      name={uploading ? "hourglass-empty" : "add-a-photo"}
                      size={22}
                      color={theme.colors.mutedForeground}
                    />
                  </Box>
                </TouchableOpacity>
              )}
            </Box>
          </ScrollView>
        </Box>

        <Box flexDirection="row" gap="s">
          {onCancel && (
            <TouchableOpacity onPress={onCancel} style={{ flex: 1 }}>
              <Box padding="m" borderRadius="m" justifyContent="center" alignItems="center">
                <Text variant="buttonLabel" fontSize={14} color="mutedForeground">
                  Cancel
                </Text>
              </Box>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={handleSubmit}
            disabled={submitting || rating === 0}
            style={{ flex: 2 }}
          >
            <Box
              padding="m"
              borderRadius="m"
              backgroundColor={rating > 0 && !submitting ? "primary" : "muted"}
              justifyContent="center"
              alignItems="center"
            >
              <Text
                variant="buttonLabel"
                color={rating > 0 && !submitting ? "white" : "mutedForeground"}
                fontSize={14}
                letterSpacing={0.5}
              >
                {submitting ? "Submitting..." : "Submit Review"}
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
