import React, { useState, useCallback, memo, useMemo } from "react";
import {
  TouchableOpacity,
  useWindowDimensions,
  Share,
  Platform,
  Linking,
  RefreshControl,
  TextInput,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams, router } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons, FontAwesome5 } from "@expo/vector-icons";
import { useQuery, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import http from "@/utils/http";
import { APP_URL, BASE_URL } from "@/utils/cfg";
import { ProductDetailsResponse, ReviewsResponse, Review, ReviewReply, Product } from "@/types/api";
import ProductSkeleton from "@/components/skeletons/product-skeleton";
import RenderHtml from "@/components/render-html";
import { ErrorHandler } from "@/components/errors";
import { ProductCarousel } from "@/components/carousel/product-carousel";
import { DesktopContainer } from "@/components/desktop-container";
import { showAlert } from "@/components/ui/alert";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";

type IconName = React.ComponentProps<typeof MaterialIcons>["name"];

type ActionType = "liked" | "disliked" | "saved";

interface ProductActions {
  liked: boolean;
  disliked: boolean;
  saved: boolean;
}

const ActionButtons = memo(
  ({
    actions,
    onAction,
    onShare,
    onAIChat,
    onTryOn,
  }: {
    actions: ProductActions;
    onAction: (type: ActionType) => void;
    onShare: () => void;
    onAIChat: () => void;
    onTryOn: () => void;
  }) => {
    const theme = useTheme<Theme>();

    return (
      <Box paddingHorizontal="l" paddingVertical="l" testID="action-buttons">
        <Box flexDirection="row" gap="m" marginBottom="l">
          <TouchableOpacity
            style={{ flex: 1 }}
            onPress={() => {
              onTryOn();
            }}
          >
            <Box backgroundColor="secondary" padding="m" borderRadius="m">
              <Box flexDirection="row" alignItems="center" justifyContent="center" gap="s">
                <MaterialIcons name="auto-fix-high" size={18} color="black" />
                <Text variant="buttonLabel" color="black" fontSize={13} letterSpacing={0.5}>
                  TRY-ON
                </Text>
              </Box>
            </Box>
          </TouchableOpacity>

          <TouchableOpacity
            style={{ flex: 1 }}
            onPress={() => {
              onAIChat();
            }}
          >
            <Box backgroundColor="primary" padding="m" borderRadius="m">
              <Box flexDirection="row" alignItems="center" justifyContent="center" gap="s">
                <MaterialIcons name="auto-awesome" size={18} color="white" />
                <Text variant="buttonLabel" color="white" fontSize={13} letterSpacing={0.5}>
                  ASK AI
                </Text>
              </Box>
            </Box>
          </TouchableOpacity>
        </Box>

        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
          <Box flexDirection="row" gap="s">
            {[
              {
                type: "liked" as const,
                icon: (actions.liked ? "favorite" : "favorite-border") as IconName,
                color: actions.liked ? theme.colors.primary : theme.colors.foreground,
              },
              {
                type: "disliked" as const,
                icon: (actions.disliked ? "thumb-down" : "thumb-down-off-alt") as IconName,
                color: actions.disliked ? theme.colors.destructive : theme.colors.foreground,
              },
              {
                type: "saved" as const,
                icon: (actions.saved ? "bookmark" : "bookmark-border") as IconName,
                color: actions.saved ? theme.colors.secondary : theme.colors.foreground,
              },
            ].map((btn) => (
              <TouchableOpacity
                key={btn.type}
                onPress={() => {
                  onAction(btn.type);
                }}
              >
                <Box
                  width={48}
                  height={48}
                  borderRadius="full"
                  backgroundColor="card"
                  justifyContent="center"
                  alignItems="center"
                  borderWidth={1}
                  borderColor="muted"
                >
                  <MaterialIcons name={btn.icon} size={22} color={btn.color} />
                </Box>
              </TouchableOpacity>
            ))}
          </Box>

          <TouchableOpacity
            onPress={() => {
              onShare();
            }}
          >
            <Box
              width={48}
              height={48}
              borderRadius="full"
              backgroundColor="card"
              justifyContent="center"
              alignItems="center"
              borderWidth={1}
              borderColor="muted"
            >
              <MaterialIcons name="share" size={22} color={theme.colors.foreground} />
            </Box>
          </TouchableOpacity>
        </Box>
      </Box>
    );
  },
);
ActionButtons.displayName = "ActionButtons";

const ProductInfo = memo(({ p }: { p?: Product }) => {
  const theme = useTheme<Theme>();
  if (!p) return null;

  const handleOpenURL = () => {
    if (p.URL) {
      Linking.openURL(p.URL);
    }
  };

  const handlePriceHistory = () => {
    router.push({
      pathname: "/product/[id]/price-history",
      params: {
        id: p.ID,
        title: p.Title,
        currentPrice: p.Price,
        currency: p.Currency,
      },
    });
  };

  return (
    <Box paddingHorizontal="l">
      <Box marginBottom="l">
        <Box
          flexDirection="row"
          alignItems="center"
          justifyContent="space-between"
          marginBottom="xs"
        >
          {p.Brand ? (
            <Text
              variant="captionBold"
              color="primary"
              textTransform="uppercase"
              letterSpacing={1.5}
              fontSize={12}
            >
              {p.Brand}
            </Text>
          ) : (
            <Box />
          )}
        </Box>
        <Text variant="subheader" fontSize={24} lineHeight={30} marginBottom="s">
          {p.Title}
        </Text>
        <Text variant="header" color="primary" fontSize={30}>
          {`${p.Currency} ${p.Price}`}
        </Text>
      </Box>

      <TouchableOpacity onPress={handlePriceHistory} activeOpacity={0.7}>
        <Box
          backgroundColor="card"
          borderRadius="m"
          padding="m"
          marginBottom="l"
          style={{
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.05,
            shadowRadius: 4,
            elevation: 1,
          }}
        >
          <Box flexDirection="row" alignItems="center">
            <Box
              width={40}
              height={40}
              borderRadius="full"
              backgroundColor="accent"
              justifyContent="center"
              alignItems="center"
              marginRight="m"
            >
              <MaterialIcons name="trending-down" size={20} color={theme.colors.primary} />
            </Box>
            <Box flex={1}>
              <Text variant="bodySemiBold" fontSize={15}>
                Price Insights
              </Text>
              <Text variant="caption" color="mutedForeground" fontSize={13}>
                History & Trends
              </Text>
            </Box>
            <MaterialIcons name="chevron-right" size={20} color={theme.colors.mutedForeground} />
          </Box>
        </Box>
      </TouchableOpacity>

      <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
        {[
          { label: "Fabric", val: p.Fabric, icon: "texture" as IconName },
          { label: "Fit", val: p.Fit, icon: "straighten" as IconName },
          { label: "Gender", val: p.Gender, icon: "person" as IconName },
          { label: "Color", val: p.Color, icon: "palette" as IconName },
        ]
          .filter((i) => {
            if (!i.val) return false;
            if (i.label === "Color" && i.val.toLowerCase() === "default") return false;
            if (i.label === "Gender" && i.val.toLowerCase() === "unisex") return false;
            return true;
          })
          .map((item) => (
            <Box
              key={item.label}
              backgroundColor="card"
              p="m"
              borderRadius="m"
              flexBasis="48%"
              borderWidth={1}
              borderColor="muted"
            >
              <Box flexDirection="row" alignItems="center" gap="xs" marginBottom="xs">
                <MaterialIcons name={item.icon} size={12} color={theme.colors.mutedForeground} />
                <Text
                  variant="caption"
                  color="mutedForeground"
                  fontSize={11}
                  textTransform="uppercase"
                >
                  {item.label}
                </Text>
              </Box>
              <Text variant="bodySemiBold" fontSize={14}>
                {item.val}
              </Text>
            </Box>
          ))}
      </Box>

      {p.Desc && (
        <Box marginBottom="l">
          <Text
            variant="bodyBold"
            marginBottom="s"
            fontSize={16}
            textTransform="uppercase"
            letterSpacing={0.5}
          >
            The Story
          </Text>
          <Box paddingTop="s">
            <RenderHtml html={p.Desc} />
          </Box>
        </Box>
      )}

      {p.Store && (
        <Box
          marginBottom="l"
          padding="m"
          backgroundColor="card"
          borderRadius="m"
          borderWidth={1}
          borderColor="muted"
        >
          <Box
            flexDirection="row"
            alignItems="center"
            gap="m"
            marginBottom={p.Store.Flags?.length ? "s" : "none"}
          >
            {p.Store.Logo ? (
              <Image
                source={{ uri: p.Store.Logo }}
                style={{ width: 40, height: 40, borderRadius: 20 }}
                contentFit="contain"
              />
            ) : (
              <Box
                width={40}
                height={40}
                borderRadius="full"
                backgroundColor="secondary"
                justifyContent="center"
                alignItems="center"
              >
                <MaterialIcons name="store" size={20} color={theme.colors.foreground} />
              </Box>
            )}
            <Box flex={1}>
              <Text variant="bodyBold" fontSize={15}>
                {p.Store.Name || p.Store.Domain}
              </Text>
              {p.Store.Name && (
                <Text variant="caption" color="mutedForeground" fontSize={12}>
                  {p.Store.Domain}
                </Text>
              )}
            </Box>
          </Box>
          {p.Store.Flags && p.Store.Flags.length > 0 && (
            <Box flexDirection="row" flexWrap="wrap" gap="s">
              {p.Store.Flags.map((flag) => (
                <Box
                  key={flag}
                  backgroundColor="secondary"
                  paddingHorizontal="s"
                  paddingVertical="xs"
                  borderRadius="s"
                >
                  <Text variant="caption" color="foreground" fontSize={10} fontWeight="600">
                    {flag.toUpperCase()}
                  </Text>
                </Box>
              ))}
            </Box>
          )}
        </Box>
      )}

      {p.URL && (
        <TouchableOpacity onPress={handleOpenURL}>
          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="center"
            padding="m"
            backgroundColor="muted"
            borderRadius="m"
            marginBottom="xl"
          >
            <MaterialIcons name="shopping-bag" size={18} color={theme.colors.primary} />
            <Text
              variant="buttonLabel"
              color="primary"
              marginLeft="s"
              fontSize={14}
              letterSpacing={0.5}
            >
              SHOP AT STORE
            </Text>
          </Box>
        </TouchableOpacity>
      )}
    </Box>
  );
});
ProductInfo.displayName = "ProductInfo";

interface StarRatingProps {
  rating: number;
  size?: number;
  onRate?: (rating: number) => void;
  readonly?: boolean;
}

const StarRating = memo(({ rating, size = 24, onRate, readonly = false }: StarRatingProps) => {
  const theme = useTheme<Theme>();
  const [hovered, setHovered] = useState(0);
  const active = hovered || rating;

  return (
    <Box flexDirection="row" gap="xs">
      {[1, 2, 3, 4, 5].map((star) => (
        <TouchableOpacity
          key={star}
          disabled={readonly || !onRate}
          onPress={() => onRate?.(star)}
          onPressIn={() => !readonly && setHovered(star)}
          onPressOut={() => setHovered(0)}
          activeOpacity={0.6}
          hitSlop={4}
        >
          <MaterialIcons
            name={star <= active ? "star" : "star-border"}
            size={size}
            color={star <= active ? theme.colors.secondary : theme.colors.border}
          />
        </TouchableOpacity>
      ))}
    </Box>
  );
});

StarRating.displayName = "StarRating";

interface RatingSummaryProps {
  average: number;
  total: number;
  counts: Record<number, number>;
}

const RatingSummary = memo(({ average, total, counts }: RatingSummaryProps) => {
  if (total === 0) return null;

  const maxCount = Math.max(...Object.values(counts), 1);

  return (
    <Box paddingHorizontal="l" marginBottom="l">
      <Box flexDirection="row" alignItems="center" gap="l">
        <Box alignItems="center">
          <Text variant="header" fontSize={42} color="foreground">
            {average.toFixed(1)}
          </Text>
          <StarRating rating={Math.round(average)} size={16} readonly />
          <Text variant="caption" color="mutedForeground" fontSize={12} marginTop="xs">
            {total} {total === 1 ? "review" : "reviews"}
          </Text>
        </Box>

        <Box flex={1} gap="xs">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = counts[star] || 0;
            const pct = total > 0 ? (count / maxCount) * 100 : 0;
            return (
              <Box key={star} flexDirection="row" alignItems="center" gap="s">
                <Text variant="caption" fontSize={12} color="mutedForeground" style={{ width: 12 }}>
                  {star}
                </Text>
                <Box
                  flex={1}
                  height={6}
                  backgroundColor="muted"
                  borderRadius="full"
                  overflow="hidden"
                >
                  <Box
                    style={{ width: `${pct}%` }}
                    height="100%"
                    backgroundColor="primary"
                    borderRadius="full"
                  />
                </Box>
                <Text
                  variant="caption"
                  fontSize={11}
                  color="mutedForeground"
                  style={{ width: 20 }}
                  textAlign="right"
                >
                  {count}
                </Text>
              </Box>
            );
          })}
        </Box>
      </Box>
    </Box>
  );
});
RatingSummary.displayName = "RatingSummary";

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
      showAlert("Permission needed", "Allow photo access to upload review images.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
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
      showAlert("Upload failed", "Could not upload image. Try again.");
    } finally {
      setUploading(false);
    }
  }, [images.length]);

  const removeImage = useCallback((idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const handleSubmit = useCallback(async () => {
    if (rating === 0) {
      showAlert("Rating required", "Select a star rating before submitting.");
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
      showAlert("Error", msg);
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

interface ReviewItemProps {
  review: Review;
  onDelete?: (id: number) => void;
  isOwn?: boolean;
  productId?: string;
}

function avatarUri(av: string | undefined | null): string | null {
  if (!av) return null;
  return av.startsWith("http") || av.startsWith("data:") ? av : `${BASE_URL}${av}`;
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// ─── Reply ────────────────────────────────────────────────────────────────────

const ReplyItem = memo(
  ({ reply: r, onDelete }: { reply: ReviewReply; onDelete?: (id: number) => void }) => {
    const theme = useTheme<Theme>();
    const c = theme.colors;
    const avatar = useMemo(() => avatarUri(r.User.Avatar), [r.User.Avatar]);

    return (
      <Box flexDirection="row" gap="s" paddingVertical="s">
        <Box style={[styles.replyAvatar, { backgroundColor: c.accent }]} overflow="hidden">
          {avatar ? (
            <Image
              source={{ uri: avatar }}
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
            />
          ) : (
            <FontAwesome5 name="user-astronaut" size={9} color={c.primary} />
          )}
        </Box>
        <Box flex={1}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center">
            <Text variant="captionBold" fontSize={12} color="foreground">
              {r.User.Name}
            </Text>
            <Box flexDirection="row" alignItems="center" gap="s">
              <Text variant="caption" fontSize={10} color="mutedForeground">
                {fmtDate(r.CreatedAt)}
              </Text>
              {onDelete && (
                <TouchableOpacity onPress={() => onDelete(r.ID)} hitSlop={8}>
                  <MaterialIcons name="close" size={13} color={c.mutedForeground} />
                </TouchableOpacity>
              )}
            </Box>
          </Box>
          <Text variant="body" fontSize={13} color="foreground" marginTop="xs">
            {r.Text}
          </Text>
        </Box>
      </Box>
    );
  },
);
ReplyItem.displayName = "ReplyItem";

// ─── Review ───────────────────────────────────────────────────────────────────

const ReviewItem = memo(({ review: r, onDelete, isOwn, productId }: ReviewItemProps) => {
  const theme = useTheme<Theme>();
  const c = theme.colors;
  const queryClient = useQueryClient();
  const { width: windowWidth } = useWindowDimensions();
  const [showReplies, setShowReplies] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replying, setReplying] = useState(false);

  const userAvatar = useMemo(() => avatarUri(r.User.Avatar), [r.User.Avatar]);

  const statusLabel = useMemo(() => {
    if (r.Status === "pending") return { text: "Pending", color: "#F59E0B" };
    if (r.Status === "rejected") return { text: "Rejected", color: c.destructive };
    return null;
  }, [r.Status, c.destructive]);

  const imgSize = Math.min(88, (windowWidth - 96) / 3);

  const { data: repliesData, refetch: refetchReplies } = useQuery({
    queryKey: [`/review/${r.ID}/replies`],
    queryFn: async () => (await http.get(`/review/${r.ID}/replies`)).data,
    enabled: showReplies,
  });

  const handleReply = useCallback(async () => {
    if (!replyText.trim()) return;
    try {
      await http.post("/review/reply", { review_id: r.ID, text: replyText });
      setReplyText("");
      setReplying(false);
      refetchReplies();
      if (productId) queryClient.invalidateQueries({ queryKey: [`/product/${productId}/reviews`] });
    } catch {
      showAlert("Error", "Failed to post reply");
    }
  }, [replyText, r.ID, refetchReplies, productId, queryClient]);

  const handleDeleteReply = useCallback(
    async (id: number) => {
      try {
        await http.delete(`/review/reply/${id}`);
        refetchReplies();
        if (productId)
          queryClient.invalidateQueries({ queryKey: [`/product/${productId}/reviews`] });
      } catch {
        showAlert("Error", "Failed to delete reply");
      }
    },
    [refetchReplies, productId, queryClient],
  );

  const replies: ReviewReply[] = repliesData?.replies ?? [];

  return (
    <Box paddingHorizontal="l" paddingVertical="m">
      <Box flexDirection="row" gap="m">
        {/* Avatar */}
        <Box style={[styles.avatar, { backgroundColor: c.muted }]} overflow="hidden">
          {userAvatar ? (
            <Image
              source={{ uri: userAvatar }}
              style={{ width: "100%", height: "100%" }}
              resizeMode="cover"
            />
          ) : (
            <MaterialIcons name="person" size={18} color={c.mutedForeground} />
          )}
        </Box>

        <Box flex={1} gap="xs">
          {/* Name + date + delete */}
          <Box flexDirection="row" justifyContent="space-between" alignItems="flex-start">
            <Box>
              <Box flexDirection="row" alignItems="center" gap="s">
                <Text variant="bodyBold" fontSize={14}>
                  {r.User.Name}
                </Text>
                {isOwn && (
                  <View style={[styles.ownBadge, { backgroundColor: c.accent }]}>
                    <Text
                      variant="captionExtraBold"
                      fontSize={9}
                      color="primary"
                      letterSpacing={0.5}
                    >
                      YOU
                    </Text>
                  </View>
                )}
              </Box>
              <Box flexDirection="row" alignItems="center" gap="s" marginTop="xs">
                <StarRating rating={r.Rating} size={12} readonly />
                <Text variant="caption" fontSize={11} color="mutedForeground">
                  {fmtDate(r.CreatedAt)}
                </Text>
              </Box>
            </Box>

            {isOwn && onDelete && (
              <TouchableOpacity onPress={() => onDelete(r.ID)} hitSlop={10}>
                <MaterialIcons name="delete-outline" size={17} color={c.mutedForeground} />
              </TouchableOpacity>
            )}
          </Box>

          {/* Status badge */}
          {statusLabel && (
            <View style={[styles.statusBadge, { backgroundColor: statusLabel.color + "18" }]}>
              <Text
                variant="captionBold"
                fontSize={10}
                style={{ color: statusLabel.color }}
                letterSpacing={0.5}
              >
                {statusLabel.text.toUpperCase()}
              </Text>
            </View>
          )}

          {/* Review text */}
          {r.Text ? (
            <Text variant="body" fontSize={14} color="foreground" lineHeight={22}>
              {r.Text}
            </Text>
          ) : null}

          {/* Images */}
          {r.Images && r.Images.length > 0 && (
            <Box flexDirection="row" flexWrap="wrap" gap="s" marginTop="xs">
              {r.Images.map((img) => (
                <TouchableOpacity key={img.ID} activeOpacity={0.85}>
                  <Image
                    source={{ uri: img.URL }}
                    style={{ width: imgSize, height: imgSize, borderRadius: 8 }}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
              ))}
            </Box>
          )}

          {/* Reply toggle */}
          <TouchableOpacity
            onPress={() => setShowReplies((v) => !v)}
            hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
            style={{ alignSelf: "flex-start", marginTop: 2 }}
          >
            <Box flexDirection="row" alignItems="center" gap="xs">
              <MaterialIcons
                name={showReplies ? "chat-bubble" : "chat-bubble-outline"}
                size={13}
                color={showReplies ? c.primary : c.mutedForeground}
              />
              <Text
                variant="captionSemiBold"
                fontSize={12}
                color={showReplies ? "primary" : "mutedForeground"}
              >
                {r.ReplyCount > 0
                  ? `${r.ReplyCount} ${r.ReplyCount === 1 ? "reply" : "replies"}`
                  : "Reply"}
              </Text>
            </Box>
          </TouchableOpacity>

          {/* Replies section */}
          {showReplies && (
            <Box
              marginTop="s"
              borderRadius="m"
              borderWidth={1}
              borderColor="border"
              backgroundColor="background"
              overflow="hidden"
            >
              {/* Replies list */}
              {replies.length > 0 && (
                <Box paddingHorizontal="m" paddingTop="s">
                  {replies.map((reply, idx) => (
                    <Box key={reply.ID}>
                      <ReplyItem reply={reply} onDelete={handleDeleteReply} />
                      {idx < replies.length - 1 && (
                        <View style={[styles.replyDivider, { backgroundColor: c.border }]} />
                      )}
                    </Box>
                  ))}
                </Box>
              )}

              {/* Reply input */}
              <Box padding="m" borderTopWidth={replies.length > 0 ? 1 : 0} borderColor="border">
                {replying ? (
                  <Box flexDirection="row" alignItems="flex-end" gap="s">
                    <Box
                      flex={1}
                      borderRadius="m"
                      borderWidth={1}
                      borderColor="border"
                      backgroundColor="card"
                    >
                      <TextInput
                        value={replyText}
                        onChangeText={setReplyText}
                        multiline
                        placeholder="Write a reply…"
                        placeholderTextColor={c.mutedForeground}
                        autoFocus
                        style={{
                          color: c.foreground,
                          fontSize: 13,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          minHeight: 36,
                          maxHeight: 80,
                          fontFamily: "Poppins_400Regular",
                        }}
                      />
                    </Box>
                    <TouchableOpacity onPress={handleReply} disabled={!replyText.trim()}>
                      <View
                        style={[
                          styles.sendBtn,
                          { backgroundColor: replyText.trim() ? c.primary : c.muted },
                        ]}
                      >
                        <MaterialIcons
                          name="send"
                          size={14}
                          color={replyText.trim() ? "white" : c.mutedForeground}
                        />
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        setReplying(false);
                        setReplyText("");
                      }}
                      hitSlop={8}
                    >
                      <MaterialIcons name="close" size={18} color={c.mutedForeground} />
                    </TouchableOpacity>
                  </Box>
                ) : (
                  <TouchableOpacity onPress={() => setReplying(true)} activeOpacity={0.7}>
                    <Box
                      flexDirection="row"
                      alignItems="center"
                      gap="s"
                      backgroundColor="muted"
                      borderRadius="m"
                      paddingHorizontal="m"
                      paddingVertical="s"
                    >
                      <MaterialIcons name="edit" size={13} color={c.mutedForeground} />
                      <Text variant="caption" fontSize={12} color="mutedForeground">
                        Write a reply…
                      </Text>
                    </Box>
                  </TouchableOpacity>
                )}
              </Box>
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
});

ReviewItem.displayName = "ReviewItem";

export default function ProductDetails() {
  const theme = useTheme<Theme>();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);

  const {
    data,
    error,
    isLoading,
    refetch: refetchProduct,
  } = useQuery<ProductDetailsResponse>({
    queryKey: [`/product/${id}`],
    enabled: !!id,
  });

  const actions: ProductActions = useMemo(
    () => ({
      liked: data?.user_action === "like",
      disliked: data?.user_action === "dislike",
      saved: data?.is_bookmarked ?? false,
    }),
    [data],
  );

  const {
    data: reviewPages,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch: refetchReviews,
  } = useInfiniteQuery<ReviewsResponse>({
    queryKey: [`/product/${id}/reviews`],
    queryFn: async ({ pageParam = 1 }) => {
      const res = await http.get(`/product/${id}/reviews?page=${pageParam}`);
      return res.data;
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.next ? allPages.length + 1 : undefined;
    },
    enabled: !!id,
  });

  const { data: myReview } = useQuery<{ review: Review | null }>({
    queryKey: [`/product/${id}/my-review`],
    queryFn: async () => {
      const res = await http.get(`/product/${id}/my-review`);
      return res.data;
    },
    enabled: !!id,
    retry: false,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetchProduct(), refetchReviews()]);
    setRefreshing(false);
  }, [refetchProduct, refetchReviews]);

  const handleAction = useCallback(
    async (type: "liked" | "disliked" | "saved") => {
      if (!data?.product) return;

      const previousData = queryClient.getQueryData<ProductDetailsResponse>([`/product/${id}`]);

      // Optimistically update the query data
      queryClient.setQueryData<ProductDetailsResponse>([`/product/${id}`], (old) => {
        if (!old) return old;
        return {
          ...old,
          user_action:
            type === "saved"
              ? old.user_action
              : old.user_action === (type === "liked" ? "like" : "dislike")
                ? null
                : type === "liked"
                  ? "like"
                  : "dislike",
          is_bookmarked: type === "saved" ? !old.is_bookmarked : old.is_bookmarked,
        };
      });

      try {
        const path = type === "saved" ? "/bookmark" : "/event";
        const body =
          type === "saved"
            ? { product_id: data.product.ID }
            : {
                product_id: data.product.ID,
                action: type === "liked" ? "like" : "dislike",
              };
        await http.post(path, body);
        queryClient.invalidateQueries({ queryKey: [`/product/${id}`] });
      } catch (err) {
        console.error("Action failed:", err);
        if (previousData) {
          queryClient.setQueryData([`/product/${id}`], previousData);
        }
      }
    },
    [data, id, queryClient],
  );

  const handleReviewSubmit = useCallback(() => {
    setShowReviewForm(false);
    queryClient.invalidateQueries({ queryKey: [`/product/${id}/reviews`] });
    queryClient.invalidateQueries({ queryKey: [`/product/${id}/my-review`] });
  }, [id, queryClient]);

  const handleDeleteReview = useCallback(
    async (reviewId: number) => {
      try {
        await http.delete(`/review/${reviewId}`);
        queryClient.setQueryData([`/product/${id}/my-review`], { review: null });
        queryClient.invalidateQueries({ queryKey: [`/product/${id}/reviews`] });
      } catch (err) {
        console.error("Delete review failed:", err);
      }
    },
    [id, queryClient],
  );

  const handleShare = useCallback(async () => {
    if (!data?.product) return;

    const shareUrl = `${APP_URL}/product/${data.product.ID}`;
    const shareContent = {
      message: `Check out this ${data.product.Category} from ${data.product.Brand || "Tokio"}: ${data.product.Title}`,
      url: shareUrl,
      title: data.product.Title,
    };

    try {
      if (Platform.OS === "ios" || Platform.OS === "android") {
        await Share.share({
          message: `${shareContent.message}\n\n${shareUrl}`,
          url: shareUrl,
          title: shareContent.title,
        });
      } else {
        if (navigator.share) {
          await navigator.share(shareContent);
        } else {
          await navigator.clipboard.writeText(`${shareContent.message}\n\n${shareUrl}`);
        }
      }
    } catch (error) {
      console.log("Share cancelled or failed:", error);
    }
  }, [data]);

  const handleAIChat = useCallback(() => {
    if (!data?.product) return;

    router.push({
      pathname: "/(tabs)/spotlight",
      params: {
        from: "product",
        sharedProduct: JSON.stringify({
          id: data.product.ID,
          title: data.product.Title,
          price: data.product.Price,
          currency: data.product.Currency,
          category: data.product.Category,
          brand: data.product.Brand,
          image: data.product.Images?.[0],
          fabric: data.product.Fabric,
          fit: data.product.Fit,
          gender: data.product.Gender,
          color: data.product.Color,
          desc: data.product.Desc,
        }),
      },
    });
  }, [data]);

  const handleTryOn = useCallback(() => {
    if (!data?.product) return;

    router.push({
      pathname: "/product/[id]/try-on",
      params: {
        productId: data.product.ID,
        productImage: data.product.Images?.[0],
        productTitle: data.product.Title,
        fit: data.product.Fit,
        fabric: data.product.Fabric,
      },
    });
  }, [data]);

  if (error) {
    return <ErrorHandler error={error} onBack={() => router.back()} />;
  }

  if (isLoading && !data) return <ProductSkeleton />;

  const isDesktop = windowWidth > 768;
  const reviews = reviewPages?.pages?.flatMap((p) => p?.reviews ?? []) ?? [];
  const summary = reviewPages?.pages?.[0]?.summary;
  const reviewTotal = reviewPages?.pages?.[0]?.total || 0;
  const hasReviewed = !!myReview?.review;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right", "bottom"]}
    >
      <Box flex={1} backgroundColor="background">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "padding"}
          style={{ flex: 1 }}
          keyboardVerticalOffset={Platform.OS === "ios" ? insets.bottom + 90 : 0}
        >
          <DesktopContainer maxWidth={800}>
            <Box position="absolute" top={0} left={0} zIndex={10} padding="m">
              <TouchableOpacity
                onPress={() => {
                  if (router.canGoBack()) {
                    router.back();
                  } else {
                    router.replace("/home");
                  }
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Box
                  width={40}
                  height={40}
                  borderRadius="full"
                  backgroundColor="card"
                  alignItems="center"
                  justifyContent="center"
                  style={{
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: 0.1,
                    shadowRadius: 4,
                    elevation: 2,
                  }}
                >
                  <MaterialIcons name="arrow-back" size={24} color={theme.colors.foreground} />
                </Box>
              </TouchableOpacity>
            </Box>
            <FlashList
              data={reviews}
              keyExtractor={(item) => item.ID.toString()}
              keyboardDismissMode="on-drag"
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={theme.colors.primary}
                />
              }
              onEndReached={() => {
                if (hasNextPage && !isFetchingNextPage) {
                  fetchNextPage();
                }
              }}
              renderItem={({ item }) => (
                <Box width="100%" alignItems="center">
                  <Box width="100%">
                    <ReviewItem
                      review={item}
                      isOwn={item.ID === myReview?.review?.ID}
                      onDelete={handleDeleteReview}
                    />
                  </Box>
                </Box>
              )}
              ListHeaderComponent={
                <Box alignItems="center" width="100%">
                  <ProductCarousel
                    images={data?.product?.Images}
                    width={isDesktop ? 500 : windowWidth}
                    height={isDesktop ? 650 : windowWidth * 1.35}
                    isDesktop={isDesktop}
                  />
                  <Box width="100%">
                    <ActionButtons
                      actions={actions}
                      onAction={handleAction}
                      onShare={handleShare}
                      onAIChat={handleAIChat}
                      onTryOn={handleTryOn}
                    />
                    <ProductInfo p={data?.product} />

                    {summary && summary.total > 0 && (
                      <RatingSummary
                        average={summary.average}
                        total={summary.total}
                        counts={summary.counts}
                      />
                    )}

                    <Box
                      flexDirection="row"
                      justifyContent="space-between"
                      alignItems="center"
                      paddingHorizontal="l"
                      marginBottom="m"
                    >
                      <Text variant="subheader" fontSize={20}>
                        Reviews ({reviewTotal})
                      </Text>
                      {!hasReviewed && !showReviewForm && (
                        <TouchableOpacity
                          onPress={() => {
                            setShowReviewForm(true);
                          }}
                        >
                          <Box
                            flexDirection="row"
                            alignItems="center"
                            gap="xs"
                            backgroundColor="primary"
                            px="m"
                            py="s"
                            borderRadius="m"
                          >
                            <MaterialIcons name="rate-review" size={16} color="white" />
                            <Text variant="buttonLabel" color="white" fontSize={13}>
                              Write Review
                            </Text>
                          </Box>
                        </TouchableOpacity>
                      )}
                    </Box>
                    {showReviewForm && !hasReviewed && (
                      <ReviewForm
                        productId={id}
                        onSubmit={handleReviewSubmit}
                        onCancel={() => setShowReviewForm(false)}
                      />
                    )}
                  </Box>
                </Box>
              }
              ListEmptyComponent={
                !showReviewForm && !hasReviewed ? (
                  <Box alignItems="center" paddingVertical="xl">
                    <MaterialIcons
                      name="rate-review"
                      size={48}
                      color={theme.colors.mutedForeground}
                    />
                    <Text variant="body" color="mutedForeground" marginTop="m" textAlign="center">
                      No reviews yet. Be the first to review!
                    </Text>
                  </Box>
                ) : null
              }
            />
          </DesktopContainer>
        </KeyboardAvoidingView>
      </Box>
    </SafeAreaView>
  );
}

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
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  replyAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
  },
  ownBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  replyDivider: { height: 1 },
  sendBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
});
