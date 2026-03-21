import React, { memo, useMemo, useState, useCallback } from "react";
import {
  TouchableOpacity,
  Image,
  TextInput,
  useWindowDimensions,
  View,
  StyleSheet,
} from "react-native";
import { showAlert } from "@/components/ui/alert";
import { MaterialIcons, FontAwesome5 } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Review, ReviewReply } from "@/types/api";
import { BASE_URL } from "@/utils/cfg";
import StarRating from "@/components/review-stars";
import http from "@/utils/http";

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
              resizeMode="cover"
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
export default ReviewItem;

const styles = StyleSheet.create({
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
