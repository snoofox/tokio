import React, { memo } from "react";
import { TouchableOpacity } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Comment } from "@/types/api";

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

    return (
        <Box
            paddingHorizontal="l"
            paddingVertical="m"
            style={{ marginLeft: indentation, borderLeftWidth: isNested ? 1 : 0, borderLeftColor: theme.colors.border }}
        >
            <Box flexDirection="row" gap="s">
                <Box width={32} height={32} borderRadius="full" backgroundColor="secondary" justifyContent="center" alignItems="center">
                    <Text variant="caption" fontWeight="bold" color="primary">
                        {c.User.Name || "U"}
                    </Text>
                </Box>

                <Box flex={1}>
                    <Box flexDirection="row" justifyContent="space-between" mb="xs">
                        <Text variant="body" fontWeight="700" fontSize={14}>{c.User.Name}</Text>
                        <Text variant="caption" color="mutedForeground">
                            {new Date(c.CreatedAt).toLocaleDateString()}
                        </Text>
                    </Box>

                    <Text variant="body" color="foreground" lineHeight={20} mb="s">
                        {c.Text}
                    </Text>

                    <TouchableOpacity
                        onPress={() => onReplyPress(c.ID)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                        <Box flexDirection="row" alignItems="center" gap="xs">
                            <MaterialIcons name="chat-bubble-outline" size={14} color={theme.colors.primary} />
                            <Text variant="caption" color="primary" fontWeight="600">Reply</Text>
                        </Box>
                    </TouchableOpacity>
                </Box>
            </Box>

            {c.Replies && c.Replies.length > 0 && (
                <Box mt="m">
                    {c.Replies.map((reply) => renderComment(reply, level + 1))}
                </Box>
            )}
        </Box>
    );
});

export default CommentItem;
