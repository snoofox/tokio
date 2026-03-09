import React, { memo, useMemo } from "react";
import { TouchableOpacity, Image } from "react-native";
import { MaterialIcons, FontAwesome5 } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Comment } from "@/types/api";
import { BASE_URL } from "@/utils/cfg";

interface CommentItemProps {
  comment: Comment;
  level: number;
  onReplyPress: (id: number) => void;
  renderComment: (c: Comment, level: number) => React.ReactNode;
}

const CommentItem = memo<CommentItemProps>(({ comment: c, level, onReplyPress, renderComment }) => {
  const theme = useTheme<Theme>();
  const isNested = level > 0;
  const indentation = Math.min(level, 3) * 16;

  const userAvatar = useMemo(() => {
    if (!c.User.Avatar) return null;
    const avatar = c.User.Avatar;
    if (avatar.startsWith("http") || avatar.startsWith("data:")) return avatar;
    return `${BASE_URL}${avatar}`;
  }, [c.User.Avatar]);

  return (
    <Box
      paddingHorizontal="l"
      paddingVertical="m"
      style={{
        marginLeft: indentation,
        borderLeftWidth: isNested ? 1 : 0,
        borderLeftColor: theme.colors.border,
      }}
    >
      <Box flexDirection="row" gap="m">
        {/* Avatar */}
        <Box
          width={32}
          height={32}
          borderRadius="full"
          backgroundColor="accent"
          justifyContent="center"
          alignItems="center"
          borderWidth={1.5}
          borderColor="border"
          overflow="hidden"
        >
          {userAvatar ? (
            <Image
              source={{ uri: userAvatar }}
              style={{ width: "100%", height: "100%" }}
              resizeMode="cover"
            />
          ) : (
            <FontAwesome5 name="user-astronaut" size={16} color={theme.colors.primary} />
          )}
        </Box>

        {/* Content */}
        <Box flex={1}>
          <Text variant="body" lineHeight={20}>
            <Text fontWeight="800" fontSize={14} color="foreground">
              {c.User.Name}
              {"  "}
            </Text>
            <Text fontSize={14} color="foreground">
              {c.Text}
            </Text>
          </Text>

          <Box flexDirection="row" alignItems="center" gap="m" marginTop="xs">
            <Text variant="caption" color="mutedForeground" fontSize={12}>
              {new Date(c.CreatedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}
            </Text>
            <TouchableOpacity
              onPress={() => onReplyPress(c.ID)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text variant="caption" color="mutedForeground" fontWeight="700" fontSize={12}>
                Reply
              </Text>
            </TouchableOpacity>
          </Box>
        </Box>
      </Box>

      {c.Replies && c.Replies.length > 0 && (
        <Box mt="s">{c.Replies.map((reply) => renderComment(reply, level + 1))}</Box>
      )}
    </Box>
  );
});
CommentItem.displayName = "CommentItem";
export default CommentItem;
