import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
    Image,
    TouchableOpacity,
    TextInput,
    Alert,
    ActivityIndicator,
    View,
    ScrollView,
    Platform,
    useWindowDimensions,
} from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams, router } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from 'expo-haptics';
import useSWR from "swr";
import useSWRInfinite from "swr/infinite";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { IMAGE_CDN } from "@/utils/cfg";
import http from "@/utils/http";
import { ProductDetailsResponse, Comment, CommentsResponse } from "@/types/api";
import ProductSkeleton from "@/components/skeletons/product_skeleton";

interface CommentItemProps {
    comment: Comment;
    level: number;
    onReplyPress: (commentId: number) => void;
    renderComment: (comment: Comment, level: number) => React.ReactElement;
}

const CommentItem = React.memo<CommentItemProps>(({ comment: c, level, onReplyPress, renderComment }) => {
    const theme = useTheme<Theme>();

    return (
        <Box marginBottom="m" paddingHorizontal="l" style={{ paddingLeft: level > 0 ? (level * 16) + 24 : theme.spacing.l }}>
            <Box flexDirection="row" alignItems="flex-start">
                <Box
                    width={32}
                    height={32}
                    borderRadius="full"
                    backgroundColor="primary"
                    justifyContent="center"
                    alignItems="center"
                    marginRight="s"
                    marginTop="xs"
                >
                    <Text variant="caption" color="white" fontWeight="700">
                        {c.User.Name.charAt(0).toUpperCase()}
                    </Text>
                </Box>
                <Box flex={1}>
                    <Box flexDirection="row" alignItems="baseline" marginBottom="xs">
                        <Text variant="body" fontWeight="700" marginRight="s">
                            {c.User.Name}
                        </Text>
                        <Text variant="caption" color="mutedForeground">
                            {new Date(c.CreatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                        </Text>
                    </Box>
                    <Text variant="body" color="foreground" lineHeight={20} marginBottom="xs">
                        {c.Text}
                    </Text>
                    <Box flexDirection="row" alignItems="center" gap="m">
                        <TouchableOpacity
                            onPress={() => onReplyPress(c.ID)}
                            style={{ paddingVertical: 4 }}
                        >
                            <Text variant="caption" color="mutedForeground" fontWeight="600">Reply</Text>
                        </TouchableOpacity>
                    </Box>
                </Box>
            </Box>
            {c.Replies && c.Replies.map(r => renderComment(r, level + 1))}
        </Box>
    );
});

export default function ProductDetails() {
    const params = useLocalSearchParams<{ id: string }>();
    const theme = useTheme<Theme>();
    const { width: windowWidth } = useWindowDimensions();

    const [actions, setActions] = useState({
        liked: false,
        disliked: false,
        saved: false,
    });
    const [txt, setTxt] = useState("");
    const [replyTo, setReplyTo] = useState<number | null>(null);
    const [textInputHeight, setTextInputHeight] = useState(44);

    const { data, mutate: mutateProduct } = useSWR<ProductDetailsResponse>(
        params.id ? `/product/${params.id}` : null
    );

    const getKey = useCallback((idx: number, prev: CommentsResponse | null) => {
        if (prev && !prev.next) return null;
        return `/product/${params.id}/comments?page=${idx + 1}`;
    }, [params.id]);

    const {
        data: commentPages,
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

    const comments = useMemo(() =>
        commentPages ? commentPages.flatMap(page => page.comments) : [],
        [commentPages]
    );

    const handleReplyPress = useCallback((commentId: number) => {
        setReplyTo(commentId);
    }, []);

    const renderComment = useCallback((c: Comment, level = 0) => (
        <CommentItem
            key={c.ID}
            comment={c}
            level={level}
            onReplyPress={handleReplyPress}
            renderComment={renderComment}
        />
    ), [handleReplyPress]);

    const handleAction = useCallback(async (type: 'liked' | 'disliked' | 'saved') => {
        if (!data) return;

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
                    product_id: data.product.ID,
                    action: action
                });
            } else if (type === 'saved') {
                await http.post('/bookmark', {
                    product_id: data.product.ID
                });
            }
            mutateProduct();
        } catch (error) {
            console.error(`Failed to ${type === 'saved' ? 'bookmark' : 'record event'}:`, error);
            setActions(actions);
        }
    }, [data, actions, mutateProduct]);

    const handleShare = useCallback(() => {
        if (!data) return;

        // Provide haptic feedback
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

        // Navigate to spotlight with product data
        router.push({
            pathname: "/spotlight",
            params: {
                sharedProduct: JSON.stringify({
                    id: data.product.ID,
                    title: data.product.Title,
                    price: data.product.Price,
                    category: data.product.Category,
                    image: data.product.Images?.[0] || data.product.Image,
                    fabric: data.product.Fabric,
                    details: data.product.Details
                })
            }
        });
    }, [data]);

    const addComment = useCallback(async () => {
        if (!txt.trim() || !data) return;

        try {
            await http.post('/comment', {
                product_id: data.product.ID,
                text: txt.trim(),
                parent_id: replyTo
            });

            setTxt("");
            setReplyTo(null);
            setTextInputHeight(44); // Reset height when clearing text
            mutateComments();
        } catch (error) {
            console.error('Failed to add comment:', error);
        }
    }, [txt, data, replyTo, mutateComments]);

    const handleContentSizeChange = useCallback((event: any) => {
        const { height } = event.nativeEvent.contentSize;
        const minHeight = 44;
        const maxHeight = 120; // About 6 lines
        const newHeight = Math.max(minHeight, Math.min(maxHeight, height + 16)); // Add padding
        setTextInputHeight(newHeight);
    }, []);

    const handleTextChange = useCallback((text: string) => {
        setTxt(text);
        // Reset height when text is cleared
        if (text === "") {
            setTextInputHeight(44);
        }
    }, []);

    const isDesktop = windowWidth > 768;
    const carouselWidth = isDesktop ? 500 : windowWidth;
    const carouselHeight = isDesktop ? 650 : carouselWidth * 1.35;

    const renderProductHeader = useMemo(() => {
        if (!data) return null;
        const product = data.product;

        return (
            <View style={{ alignItems: 'center', width: '100%' }}>
                <Box
                    style={{
                        height: carouselHeight,
                        width: carouselWidth,
                        overflow: 'hidden',
                        marginTop: isDesktop ? 20 : 0,
                        borderRadius: isDesktop ? theme.borderRadii.l : 0,
                    }}
                >
                    <ScrollView
                        horizontal
                        pagingEnabled
                        showsHorizontalScrollIndicator={true}
                        style={{ width: carouselWidth, height: '100%' }}
                        contentContainerStyle={{ height: '100%' }}
                        scrollEventThrottle={16}
                    >
                        {product.Images?.map((image, index) => (
                            <Box
                                key={index}
                                width={carouselWidth}
                                height="100%"
                                backgroundColor="card"
                            >
                                <Image
                                    source={{ uri: `${IMAGE_CDN}${image}` }}
                                    style={{ width: "100%", height: "100%" }}
                                    resizeMode="contain"
                                />
                            </Box>
                        ))}
                    </ScrollView>
                </Box>

                <Box width="100%" style={{ maxWidth: isDesktop ? 800 : '100%' }}>
                    <Box
                        flexDirection="row"
                        justifyContent="space-around"
                        alignItems="center"
                        paddingVertical="xl"
                        paddingHorizontal="l"
                        backgroundColor="background"
                    >
                        <TouchableOpacity onPress={() => handleAction('liked')} style={{ minWidth: 44, minHeight: 44 }}>
                            <Box
                                width={56}
                                height={56}
                                borderRadius="full"
                                backgroundColor={actions.liked ? "primary" : "card"}
                                justifyContent="center"
                                alignItems="center"
                                style={{ shadowColor: "#000", shadowOpacity: 0.1, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4, elevation: 3 }}
                            >
                                <Ionicons name={actions.liked ? "heart" : "heart-outline"} size={24} color={actions.liked ? theme.colors.white : theme.colors.foreground} />
                            </Box>
                        </TouchableOpacity>

                        <TouchableOpacity onPress={() => handleAction('disliked')} style={{ minWidth: 44, minHeight: 44 }}>
                            <Box
                                width={56}
                                height={56}
                                borderRadius="full"
                                backgroundColor={actions.disliked ? "destructive" : "card"}
                                justifyContent="center"
                                alignItems="center"
                                style={{ shadowColor: "#000", shadowOpacity: 0.1, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4, elevation: 3 }}
                            >
                                <Ionicons name={actions.disliked ? "thumbs-down" : "thumbs-down-outline"} size={24} color={actions.disliked ? theme.colors.white : theme.colors.foreground} />
                            </Box>
                        </TouchableOpacity>

                        <TouchableOpacity onPress={() => handleAction('saved')} style={{ minWidth: 44, minHeight: 44 }}>
                            <Box
                                width={56}
                                height={56}
                                borderRadius="full"
                                backgroundColor={actions.saved ? "primary" : "card"}
                                justifyContent="center"
                                alignItems="center"
                                style={{ shadowColor: "#000", shadowOpacity: 0.1, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4, elevation: 3 }}
                            >
                                <Ionicons name={actions.saved ? "bookmark" : "bookmark-outline"} size={24} color={actions.saved ? theme.colors.white : theme.colors.foreground} />
                            </Box>
                        </TouchableOpacity>

                        <TouchableOpacity onPress={handleShare} style={{ minWidth: 44, minHeight: 44 }}>
                            <Box
                                width={56}
                                height={56}
                                borderRadius="full"
                                backgroundColor="card"
                                justifyContent="center"
                                alignItems="center"
                                style={{ shadowColor: "#000", shadowOpacity: 0.1, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4, elevation: 3 }}
                            >
                                <Ionicons name="share-outline" size={24} color={theme.colors.foreground} />
                            </Box>
                        </TouchableOpacity>
                    </Box>

                    <Box paddingHorizontal="l" paddingBottom="l">
                        <Text variant="subheader" marginBottom="m" lineHeight={32}>
                            {product.Title}
                        </Text>

                        <Box flexDirection="row" alignItems="center" marginBottom="l" flexWrap="wrap">
                            <Text variant="header" color="primary" marginRight="m" marginBottom="s">
                                {product.Price}
                            </Text>
                            <Box backgroundColor="secondary" paddingHorizontal="m" paddingVertical="s" borderRadius="m">
                                <Text variant="body" textTransform="capitalize" fontWeight="500">
                                    {product.Category}
                                </Text>
                            </Box>
                        </Box>

                        {product.Fabric && (
                            <Box backgroundColor="card" padding="m" borderRadius="m" marginBottom="l" style={{ shadowColor: "#000", shadowOpacity: 0.05, shadowOffset: { width: 0, height: 1 }, shadowRadius: 2, elevation: 1 }}>
                                <Text variant="body" color="mutedForeground" marginBottom="xs">Material</Text>
                                <Text variant="body" fontWeight="500">{product.Fabric}</Text>
                            </Box>
                        )}

                        {product.Details && Object.keys(product.Details).length > 0 && (
                            <Box backgroundColor="card" padding="m" borderRadius="m" marginBottom="l" style={{ shadowColor: "#000", shadowOpacity: 0.05, shadowOffset: { width: 0, height: 1 }, shadowRadius: 2, elevation: 1 }}>
                                <Text variant="body" fontWeight="600" marginBottom="m">Details</Text>
                                {Object.entries(product.Details).map(([key, value]) => (
                                    <Box key={key} flexDirection="row" marginBottom="s" alignItems="flex-start">
                                        <Text variant="body" color="mutedForeground" style={{ minWidth: 80 }}>{key}:</Text>
                                        <Text variant="body" flex={1} marginLeft="s">{String(value)}</Text>
                                    </Box>
                                ))}
                            </Box>
                        )}
                    </Box>

                    <Box paddingHorizontal="l" paddingBottom="l">
                        <Text variant="subheader" marginBottom="m">
                            Comments ({commentPages?.[0]?.total || 0})
                        </Text>

                        {replyTo && (
                            <Box flexDirection="row" justifyContent="space-between" alignItems="center" backgroundColor="accent" padding="s" borderRadius="s" marginBottom="s">
                                <Text variant="caption" color="primary">Replying to comment...</Text>
                                <TouchableOpacity onPress={() => setReplyTo(null)}>
                                    <Ionicons name="close" size={16} color={theme.colors.primary} />
                                </TouchableOpacity>
                            </Box>
                        )}

                        <Box flexDirection="row" alignItems="flex-end" gap="s">
                            <Box
                                flex={1}
                                backgroundColor="card"
                                borderRadius="l"
                                paddingHorizontal="m"
                                style={{
                                    height: textInputHeight,
                                    borderWidth: 1,
                                    borderColor: theme.colors.border,
                                    justifyContent: 'center',
                                    overflow: 'hidden'
                                }}
                            >
                                <TextInput
                                    value={txt}
                                    onChangeText={handleTextChange}
                                    onContentSizeChange={handleContentSizeChange}
                                    placeholder={replyTo ? "Write a reply..." : "Add a comment..."}
                                    placeholderTextColor={theme.colors.mutedForeground}
                                    style={{
                                        color: theme.colors.foreground,
                                        fontSize: 16,
                                        lineHeight: 20,
                                        paddingVertical: 12,
                                        paddingHorizontal: 0,
                                        textAlignVertical: 'top',
                                        minHeight: 20,
                                        maxHeight: 96, // About 5 lines
                                        outlineWidth: 0,
                                        ...(Platform.OS === 'web' && {
                                            scrollbarWidth: 'none',
                                            msOverflowStyle: 'none'
                                        })
                                    }}
                                    multiline
                                    scrollEnabled={false}
                                />
                            </Box>
                            <TouchableOpacity onPress={addComment} disabled={!txt.trim()} style={{ minWidth: 44, minHeight: 44 }}>
                                <Box backgroundColor={txt.trim() ? "primary" : "muted"} width={44} height={44} borderRadius="full" justifyContent="center" alignItems="center">
                                    <Ionicons name="arrow-up" size={20} color={theme.colors.white} />
                                </Box>
                            </TouchableOpacity>
                        </Box>
                    </Box>
                </Box>
            </View>
        );
    }, [data, actions, carouselWidth, carouselHeight, isDesktop, theme, handleAction, handleShare, commentPages, replyTo, txt, textInputHeight, handleTextChange, handleContentSizeChange, addComment]);

    const renderFooter = useCallback(() => {
        const isLoadingMore = isValidating && commentPages && commentPages.length > 0;
        if (!isLoadingMore) return null;
        return (
            <Box paddingVertical="xl" alignItems="center">
                <ActivityIndicator size="small" color={theme.colors.primary} />
            </Box>
        );
    }, [isValidating, commentPages, theme.colors.primary]);

    const renderItem = useCallback(({ item }: { item: Comment }) => {
        const isDesktop = windowWidth > 768;
        return (
            <Box width="100%" alignItems="center">
                <Box width="100%" style={{ maxWidth: isDesktop ? 800 : '100%' }}>
                    {renderComment(item)}
                </Box>
            </Box>
        );
    }, [renderComment, windowWidth]);

    const keyExtractor = useCallback((item: Comment) => item.ID.toString(), []);

    const onEndReached = useCallback(() => {
        const isLoadingMore = isValidating && commentPages && commentPages.length > 0;
        const isEmpty = commentPages?.[0]?.comments.length === 0;
        const isReachingEnd = isEmpty || (commentPages && commentPages[commentPages.length - 1]?.next === false);

        if (!isLoadingMore && !isReachingEnd) {
            setSize(size + 1);
        }
    }, [isValidating, commentPages, size, setSize]);

    const ItemSeparatorComponent = useCallback(() => {
        const isDesktop = windowWidth > 768;
        return (
            <Box alignItems="center" width="100%">
                <Box
                    width="100%"
                    style={{ maxWidth: isDesktop ? 800 : '100%' }}
                >
                    <Box height={1} backgroundColor="border" opacity={0.5} marginVertical="s" marginHorizontal="l" />
                </Box>
            </Box>
        );
    }, [windowWidth]);

    const isLoadingMore = isValidating && commentPages && commentPages.length > 0;
    const isEmpty = commentPages?.[0]?.comments.length === 0;
    const isReachingEnd = isEmpty || (commentPages && commentPages[commentPages.length - 1]?.next === false);

    if (!data) return <ProductSkeleton />;
    const product = data.product;

    return (
        <Box flex={1} backgroundColor="background" alignItems="center">
            <FlashList
                data={comments}
                renderItem={renderItem}
                keyExtractor={keyExtractor}
                ListHeaderComponent={renderProductHeader}
                ListFooterComponent={renderFooter}
                onEndReached={onEndReached}
                onEndReachedThreshold={0.1}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                    paddingBottom: Platform.OS === "ios" ? 90 : 70,
                    width: '100%'
                }}
                ItemSeparatorComponent={ItemSeparatorComponent}
            />
        </Box>
    );
}
