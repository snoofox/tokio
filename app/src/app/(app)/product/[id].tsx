import React, { useState, useEffect, useCallback } from "react";
import {
    Image,
    Dimensions,
    TouchableOpacity,
    TextInput,
    Alert,
    ActivityIndicator,
    FlatList,
    View,
    ScrollView,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Ionicons } from "@expo/vector-icons";
import useSWR from "swr";
import useSWRInfinite from "swr/infinite";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { IMAGE_CDN } from "@/utils/cfg";
import http from "@/utils/http";
import { ProductDetailsResponse, Comment, CommentsResponse } from "@/types/api";
import ProductSkeleton from "@/components/skeletons/product_skeleton";

const { width: screenWidth } = Dimensions.get("window");

export default function ProductDetails() {
    const params = useLocalSearchParams<{ id: string }>();
    const theme = useTheme<Theme>();

    const { data, mutate: mutateProduct } = useSWR<ProductDetailsResponse>(
        params.id ? `/product/${params.id}` : null
    );

    const [actions, setActions] = useState({
        liked: false,
        disliked: false,
        saved: false,
    });
    const [imgIndex, setImgIndex] = useState(0);
    const [commentText, setCommentText] = useState("");
    const [replyingTo, setReplyingTo] = useState<number | null>(null);

    const getKey = (pageIndex: number, previousPageData: CommentsResponse | null) => {
        if (previousPageData && !previousPageData.next) return null;
        return `/product/${params.id}/comments?page=${pageIndex + 1}`;
    };

    const {
        data: commentsData,
        mutate: mutateComments,
        size,
        setSize,
        isValidating,
    } = useSWRInfinite<CommentsResponse>(getKey, {
        revalidateFirstPage: false,
        revalidateAll: false,
        persistSize: true,
        parallel: false,
    });

    useEffect(() => {
        if (data) {
            setActions({
                liked: data.user_action === 'like',
                disliked: data.user_action === 'dislike',
                saved: data.is_bookmarked,
            });
        }
    }, [data]);

    const comments = commentsData ? commentsData.flatMap(page => page.comments) : [];
    const isLoadingMore = isValidating && commentsData && commentsData.length > 0;
    const isEmpty = commentsData?.[0]?.comments.length === 0;
    const isReachingEnd = isEmpty || (commentsData && commentsData[commentsData.length - 1]?.next === false);

    const renderComment = useCallback((comment: Comment, depth = 0) => (
        <Box key={comment.ID} marginBottom="m">
            {depth > 0 && (
                <Box
                    position="absolute"
                    style={{ left: depth * 16 - 8 }}
                    top={0}
                    bottom={0}
                    width={2}
                    backgroundColor="border"
                />
            )}
            <Box
                backgroundColor={depth > 0 ? "card" : "background"}
                padding="m"
                borderRadius={depth > 0 ? "m" : undefined}
                style={{
                    marginLeft: depth * 16,
                    borderLeftWidth: depth > 0 ? 3 : 0,
                    borderLeftColor: depth > 0 ? theme.colors.primary : undefined
                }}
            >
                <Box flexDirection="row" alignItems="center" marginBottom="xs">
                    <Box
                        width={24}
                        height={24}
                        borderRadius="full"
                        backgroundColor="primary"
                        justifyContent="center"
                        alignItems="center"
                        marginRight="s"
                    >
                        <Text variant="caption" color="white" fontWeight="600">
                            {comment.User.Name.charAt(0).toUpperCase()}
                        </Text>
                    </Box>
                    <Text variant="body" fontWeight="600" marginRight="s">
                        {comment.User.Name}
                    </Text>
                    <Text variant="caption" color="mutedForeground">
                        {new Date(comment.CreatedAt).toLocaleDateString()}
                    </Text>
                </Box>
                <Text variant="body" color="foreground" marginBottom="s" lineHeight={20}>
                    {comment.Text}
                </Text>
                <Box flexDirection="row" alignItems="center" gap="l">
                    <TouchableOpacity onPress={() => setReplyingTo(comment.ID)}>
                        <Box flexDirection="row" alignItems="center">
                            <Ionicons name="chatbubble-outline" size={14} color={theme.colors.mutedForeground} />
                            <Text variant="caption" color="mutedForeground" marginLeft="xs">
                                Reply
                            </Text>
                        </Box>
                    </TouchableOpacity>
                    {comment.Replies && comment.Replies.length > 0 && (
                        <Text variant="caption" color="mutedForeground">
                            {comment.Replies.length} {comment.Replies.length === 1 ? 'reply' : 'replies'}
                        </Text>
                    )}
                </Box>
            </Box>
            {comment.Replies && comment.Replies.map(reply => renderComment(reply, depth + 1))}
        </Box>
    ), [theme.colors, setReplyingTo]);

    // Early return after all hooks are declared
    if (!data) return <ProductSkeleton />;
    const product = data.product;

    const handleImageScroll = (event: any) => {
        const contentOffset = event.nativeEvent.contentOffset.x;
        const index = Math.round(contentOffset / screenWidth);
        setImgIndex(index);
    };

    const handleAction = async (type: 'liked' | 'disliked' | 'saved') => {
        const newState = {
            ...actions,
            [type]: !actions[type],
            ...(type === 'liked' && actions.disliked ? { disliked: false } : {}),
            ...(type === 'disliked' && actions.liked ? { liked: false } : {}),
        };

        setActions(newState);

        try {
            if (type === 'liked' || type === 'disliked') {
                const action = type === 'liked' ? 'like' : 'dislike';
                await http.post('/event', {
                    product_id: product.ID,
                    action: action
                });
            } else if (type === 'saved') {
                await http.post('/bookmark', {
                    product_id: product.ID
                });
            }

            mutateProduct();
        } catch (error) {
            console.error(`Failed to ${type === 'saved' ? 'bookmark' : 'record event'}:`, error);
            setActions(actions);
        }
    };

    const handleShare = () => {
        Alert.alert("Share", "Share functionality would be implemented here");
    };

    const addComment = async () => {
        if (!commentText.trim()) return;

        try {
            await http.post('/comment', {
                product_id: product.ID,
                text: commentText.trim(),
                parent_id: replyingTo
            });

            setCommentText("");
            setReplyingTo(null);
            mutateComments();
        } catch (error) {
            console.error('Failed to add comment:', error);
        }
    };

    const renderProductHeader = () => (
        <View>
            <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onScroll={handleImageScroll}
                scrollEventThrottle={16}
            >
                {product.Images?.map((image, index) => (
                    <Box key={index} width={screenWidth} style={{ aspectRatio: 0.8 }}>
                        <Image
                            source={{ uri: `${IMAGE_CDN}${image}` }}
                            style={{ width: "100%", height: "100%" }}
                            resizeMode="cover"
                        />
                    </Box>
                ))}
            </ScrollView>

            {product.Images && product.Images.length > 1 && (
                <Box
                    position="absolute"
                    bottom={16}
                    alignSelf="center"
                    flexDirection="row"
                    backgroundColor="background"
                    paddingHorizontal="s"
                    paddingVertical="xs"
                    borderRadius="full"
                    opacity={0.9}
                >
                    {product.Images.map((_, index) => (
                        <Box
                            key={index}
                            width={8}
                            height={8}
                            borderRadius="full"
                            backgroundColor={index === imgIndex ? "primary" : "muted"}
                            marginHorizontal="xs"
                        />
                    ))}
                </Box>
            )}

            <Box
                flexDirection="row"
                justifyContent="center"
                alignItems="center"
                paddingVertical="l"
                gap="l"
            >
                <TouchableOpacity onPress={() => handleAction('liked')}>
                    <Box
                        width={60}
                        height={60}
                        borderRadius="full"
                        backgroundColor={actions.liked ? "primary" : "muted"}
                        justifyContent="center"
                        alignItems="center"
                        style={{
                            shadowColor: "#000",
                            shadowOpacity: 0.1,
                            shadowOffset: { width: 0, height: 2 },
                            shadowRadius: 4,
                            elevation: 3,
                        }}
                    >
                        <Ionicons
                            name={actions.liked ? "heart" : "heart-outline"}
                            size={28}
                            color={actions.liked ? theme.colors.white : theme.colors.foreground}
                        />
                    </Box>
                </TouchableOpacity>

                <TouchableOpacity onPress={() => handleAction('disliked')}>
                    <Box
                        width={60}
                        height={60}
                        borderRadius="full"
                        backgroundColor={actions.disliked ? "destructive" : "muted"}
                        justifyContent="center"
                        alignItems="center"
                        style={{
                            shadowColor: "#000",
                            shadowOpacity: 0.1,
                            shadowOffset: { width: 0, height: 2 },
                            shadowRadius: 4,
                            elevation: 3,
                        }}
                    >
                        <Ionicons
                            name={actions.disliked ? "thumbs-down" : "thumbs-down-outline"}
                            size={28}
                            color={actions.disliked ? theme.colors.white : theme.colors.foreground}
                        />
                    </Box>
                </TouchableOpacity>

                <TouchableOpacity onPress={() => handleAction('saved')}>
                    <Box
                        width={60}
                        height={60}
                        borderRadius="full"
                        backgroundColor={actions.saved ? "primary" : "muted"}
                        justifyContent="center"
                        alignItems="center"
                        style={{
                            shadowColor: "#000",
                            shadowOpacity: 0.1,
                            shadowOffset: { width: 0, height: 2 },
                            shadowRadius: 4,
                            elevation: 3,
                        }}
                    >
                        <Ionicons
                            name={actions.saved ? "bookmark" : "bookmark-outline"}
                            size={28}
                            color={actions.saved ? theme.colors.white : theme.colors.foreground}
                        />
                    </Box>
                </TouchableOpacity>

                <TouchableOpacity onPress={handleShare}>
                    <Box
                        width={60}
                        height={60}
                        borderRadius="full"
                        backgroundColor="muted"
                        justifyContent="center"
                        alignItems="center"
                        style={{
                            shadowColor: "#000",
                            shadowOpacity: 0.1,
                            shadowOffset: { width: 0, height: 2 },
                            shadowRadius: 4,
                            elevation: 3,
                        }}
                    >
                        <Ionicons
                            name="share-outline"
                            size={28}
                            color={theme.colors.foreground}
                        />
                    </Box>
                </TouchableOpacity>
            </Box>

            <Box paddingHorizontal="l" paddingVertical="l">
                <Text variant="subheader" marginBottom="s">
                    {product.Title}
                </Text>

                <Box flexDirection="row" alignItems="center" marginBottom="m">
                    <Text variant="header" color="primary" marginRight="m">
                        {product.Price}
                    </Text>
                    <Box
                        backgroundColor="secondary"
                        paddingHorizontal="s"
                        paddingVertical="xs"
                        borderRadius="m"
                    >
                        <Text variant="caption" textTransform="capitalize">
                            {product.Category}
                        </Text>
                    </Box>
                </Box>

                {product.Fabric && (
                    <Box marginBottom="m">
                        <Text variant="body" color="mutedForeground">
                            Material: {product.Fabric}
                        </Text>
                    </Box>
                )}

                {product.Details && Object.keys(product.Details).length > 0 && (
                    <Box marginTop="m">
                        <Text variant="body" fontWeight="600" marginBottom="s">
                            Details
                        </Text>
                        {Object.entries(product.Details).map(([key, value]) => (
                            <Box key={key} flexDirection="row" marginBottom="xs">
                                <Text variant="body" color="mutedForeground" flex={1}>
                                    {key}:
                                </Text>
                                <Text variant="body" flex={2}>
                                    {String(value)}
                                </Text>
                            </Box>
                        ))}
                    </Box>
                )}
            </Box>

            <Box paddingHorizontal="l" paddingBottom="l">
                <Text variant="body" fontWeight="600" marginBottom="m">
                    Comments {commentsData?.[0]?.total || 0}
                </Text>

                {replyingTo && (
                    <Box backgroundColor="muted" padding="s" borderRadius="m" marginBottom="m">
                        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                            <Text variant="caption" color="mutedForeground">
                                Replying to comment
                            </Text>
                            <TouchableOpacity onPress={() => setReplyingTo(null)}>
                                <Text variant="caption" color="primary">
                                    Cancel
                                </Text>
                            </TouchableOpacity>
                        </Box>
                    </Box>
                )}

                <Box
                    flexDirection="row"
                    alignItems="center"
                    marginBottom="l"
                    gap="s"
                >
                    <Box
                        flex={1}
                        backgroundColor="muted"
                        borderRadius="m"
                        paddingHorizontal="m"
                        paddingVertical="s"
                    >
                        <TextInput
                            value={commentText}
                            onChangeText={setCommentText}
                            placeholder={replyingTo ? "Write a reply..." : "Add a comment..."}
                            placeholderTextColor={theme.colors.mutedForeground}
                            style={{
                                color: theme.colors.foreground,
                                fontSize: 16,
                            }}
                            multiline
                        />
                    </Box>
                    <TouchableOpacity onPress={addComment}>
                        <Box
                            backgroundColor="primary"
                            width={40}
                            height={40}
                            borderRadius="full"
                            justifyContent="center"
                            alignItems="center"
                        >
                            <Ionicons name="send" size={20} color={theme.colors.white} />
                        </Box>
                    </TouchableOpacity>
                </Box>
            </Box>
        </View>
    );

    const renderFooter = () => {
        if (!isLoadingMore) return null;
        return (
            <Box paddingVertical="l" alignItems="center">
                <ActivityIndicator size="small" color={theme.colors.primary} />
            </Box>
        );
    };

    const onEndReached = () => {
        if (!isLoadingMore && !isReachingEnd) {
            setSize(size + 1);
        }
    };

    return (
        <Box flex={1} backgroundColor="background">
            <FlatList
                data={comments}
                renderItem={({ item }) => renderComment(item)}
                keyExtractor={(item) => item.ID.toString()}
                ListHeaderComponent={renderProductHeader}
                ListFooterComponent={renderFooter}
                onEndReached={onEndReached}
                onEndReachedThreshold={0.1}
                showsVerticalScrollIndicator={false}
            />
        </Box>
    );
}
