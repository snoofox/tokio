import React, { memo, useMemo, useState, useCallback } from "react";
import { TouchableOpacity, Image, TextInput, useWindowDimensions, Alert } from "react-native";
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

const ReplyItem = memo(
  ({ reply: r, onDelete }: { reply: ReviewReply; onDelete?: (id: number) => void }) => {
    const theme = useTheme<Theme>();
    const avatar = useMemo(() => {
      if (!r.User.Avatar) return null;
      const av = r.User.Avatar;
      return av.startsWith("http") || av.startsWith("data:") ? av : `${BASE_URL}${av}`;
    }, [r.User.Avatar]);

    return (
      <Box flexDirection="row" gap="s" paddingVertical="s">
        <Box
          width={24}
          height={24}
          borderRadius="full"
          backgroundColor="accent"
          justifyContent="center"
          alignItems="center"
          overflow="hidden"
        >
          {avatar ? (
            <Image
              source={{ uri: avatar }}
              style={{ width: "100%", height: "100%" }}
              resizeMode="cover"
            />
          ) : (
            <FontAwesome5 name="user-astronaut" size={10} color={theme.colors.primary} />
          )}
        </Box>
        <Box flex={1}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center">
            <Text fontWeight="700" fontSize={12} color="foreground">
              {r.User.Name}
            </Text>
            {onDelete && (
              <TouchableOpacity
                onPress={() => onDelete(r.ID)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <MaterialIcons name="close" size={14} color={theme.colors.mutedForeground} />
              </TouchableOpacity>
            )}
          </Box>
          <Text fontSize={13} color="foreground" lineHeight={18} marginTop="xs">
            {r.Text}
          </Text>
          <Text variant="caption" color="mutedForeground" fontSize={10} marginTop="xs">
            {new Date(r.CreatedAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            })}
          </Text>
        </Box>
      </Box>
    );
  },
);
ReplyItem.displayName = "ReplyItem";

const ReviewItem = memo(({ review: r, onDelete, isOwn, productId }: ReviewItemProps) => {
  const theme = useTheme<Theme>();
  const queryClient = useQueryClient();
  const { width: windowWidth } = useWindowDimensions();
  const [showReplies, setShowReplies] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replying, setReplying] = useState(false);

  const userAvatar = useMemo(() => {
    if (!r.User.Avatar) return null;
    const av = r.User.Avatar;
    if (av.startsWith("http") || av.startsWith("data:")) return av;
    return `${BASE_URL}${av}`;
  }, [r.User.Avatar]);

  const statusLabel = useMemo(() => {
    if (r.Status === "pending") return { text: "Pending", color: "#F59E0B" };
    if (r.Status === "rejected") return { text: "Rejected", color: theme.colors.destructive };
    return null;
  }, [r.Status, theme.colors.destructive]);

  const imgSize = Math.min(96, (windowWidth - 80) / 3);

  const { data: repliesData, refetch: refetchReplies } = useQuery({
    queryKey: [`/review/${r.ID}/replies`],
    queryFn: async () => {
      const res = await http.get(`/review/${r.ID}/replies`);
      return res.data;
    },
    enabled: showReplies,
  });

  const handleReply = useCallback(async () => {
    if (!replyText.trim()) return;
    try {
      await http.post("/review/reply", { review_id: r.ID, text: replyText });
      setReplyText("");
      setReplying(false);
      refetchReplies();
      if (productId) {
        queryClient.invalidateQueries({ queryKey: [`/product/${productId}/reviews`] });
      }
    } catch {
      Alert.alert("Error", "Failed to post reply");
    }
  }, [replyText, r.ID, refetchReplies, productId, queryClient]);

  const handleDeleteReply = useCallback(
    async (id: number) => {
      try {
        await http.delete(`/review/reply/${id}`);
        refetchReplies();
        if (productId) {
          queryClient.invalidateQueries({ queryKey: [`/product/${productId}/reviews`] });
        }
      } catch {
        Alert.alert("Error", "Failed to delete reply");
      }
    },
    [refetchReplies, productId, queryClient],
  );

  const replies: ReviewReply[] = repliesData?.replies ?? [];

  return (
    <Box paddingHorizontal="l" paddingVertical="m">
      <Box flexDirection="row" gap="m">
        {/* Avatar */}
        <Box
          width={36}
          height={36}
          borderRadius="full"
          backgroundColor="muted"
          justifyContent="center"
          alignItems="center"
          overflow="hidden"
        >
          {userAvatar ? (
            <Image
              source={{ uri: userAvatar }}
              style={{ width: "100%", height: "100%" }}
              resizeMode="cover"
            />
          ) : (
            <MaterialIcons name="person" size={20} color={theme.colors.mutedForeground} />
          )}
        </Box>

        {/* Content */}
        <Box flex={1}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="flex-start">
            <Box>
              <Text fontWeight="700" fontSize={14} color="foreground">
                {r.User.Name}
              </Text>
              <Box flexDirection="row" alignItems="center" gap="s" marginTop="xs">
                <StarRating rating={r.Rating} size={13} readonly />
                <Text variant="caption" color="mutedForeground" fontSize={11}>
                  {new Date(r.CreatedAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </Text>
              </Box>
            </Box>

            {isOwn && onDelete && (
              <TouchableOpacity
                onPress={() => onDelete(r.ID)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <MaterialIcons
                  name="delete-outline"
                  size={18}
                  color={theme.colors.mutedForeground}
                />
              </TouchableOpacity>
            )}
          </Box>

          {statusLabel && (
            <Box
              alignSelf="flex-start"
              backgroundColor="muted"
              px="s"
              py="xs"
              borderRadius="s"
              marginTop="s"
            >
              <Text
                variant="caption"
                fontSize={11}
                fontWeight="600"
                style={{ color: statusLabel.color }}
              >
                {statusLabel.text}
              </Text>
            </Box>
          )}

          {r.Text ? (
            <Text fontSize={14} color="foreground" lineHeight={20} marginTop="s">
              {r.Text}
            </Text>
          ) : null}

          {r.Images && r.Images.length > 0 && (
            <Box flexDirection="row" flexWrap="wrap" gap="s" marginTop="s">
              {r.Images.map((img) => (
                <TouchableOpacity key={img.ID}>
                  <Image
                    source={{ uri: img.URL }}
                    style={{ width: imgSize, height: imgSize, borderRadius: 10 }}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
              ))}
            </Box>
          )}

          {/* Reply toggle */}
          <Box marginTop="s">
            <TouchableOpacity
              onPress={() => setShowReplies((v) => !v)}
              hitSlop={{ top: 4, bottom: 4 }}
            >
              <Box flexDirection="row" alignItems="center" gap="xs">
                <MaterialIcons
                  name={showReplies ? "chat-bubble" : "chat-bubble-outline"}
                  size={14}
                  color={showReplies ? theme.colors.primary : theme.colors.mutedForeground}
                />
                <Text
                  fontSize={12}
                  fontWeight="600"
                  color={showReplies ? "primary" : "mutedForeground"}
                >
                  {r.ReplyCount > 0
                    ? `${r.ReplyCount} ${r.ReplyCount === 1 ? "reply" : "replies"}`
                    : "Reply"}
                </Text>
              </Box>
            </TouchableOpacity>
          </Box>

          {/* Replies */}
          {showReplies && (
            <Box marginTop="s" paddingLeft="s" backgroundColor="muted" borderRadius="m" padding="m">
              {replies.map((reply) => (
                <ReplyItem key={reply.ID} reply={reply} onDelete={handleDeleteReply} />
              ))}

              {replying ? (
                <Box marginTop="s">
                  <Box flexDirection="row" alignItems="flex-end" gap="s">
                    <Box flex={1} backgroundColor="background" borderRadius="m">
                      <TextInput
                        value={replyText}
                        onChangeText={setReplyText}
                        multiline
                        placeholder="Write a reply..."
                        placeholderTextColor={theme.colors.mutedForeground}
                        autoFocus
                        style={{
                          color: theme.colors.foreground,
                          fontSize: 14,
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                          minHeight: 38,
                          maxHeight: 80,
                          fontFamily: "Poppins_500Medium",
                        }}
                      />
                    </Box>
                    <TouchableOpacity onPress={handleReply} disabled={!replyText.trim()}>
                      <Box
                        width={34}
                        height={34}
                        borderRadius="full"
                        backgroundColor={replyText.trim() ? "primary" : "muted"}
                        justifyContent="center"
                        alignItems="center"
                      >
                        <MaterialIcons
                          name="send"
                          size={15}
                          color={replyText.trim() ? "white" : theme.colors.mutedForeground}
                        />
                      </Box>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        setReplying(false);
                        setReplyText("");
                      }}
                    >
                      <MaterialIcons name="close" size={20} color={theme.colors.mutedForeground} />
                    </TouchableOpacity>
                  </Box>
                </Box>
              ) : (
                <Box marginTop="s">
                  <TouchableOpacity onPress={() => setReplying(true)}>
                    <Text fontSize={12} fontWeight="600" color="primary">
                      Write a reply...
                    </Text>
                  </TouchableOpacity>
                </Box>
              )}
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
});
ReviewItem.displayName = "ReviewItem";
export default ReviewItem;
