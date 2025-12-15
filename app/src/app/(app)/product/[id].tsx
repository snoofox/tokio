import React, { useState, useEffect } from "react";
import {
    ScrollView,
    Image,
    Dimensions,
    TouchableOpacity,
    TextInput,
    Alert,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Ionicons } from "@expo/vector-icons";
import useSWR from "swr";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { IMAGE_CDN } from "@/utils/cfg";
import http from "@/utils/http";
import { ProductDetailsResponse, ProductComment } from "@/types/api";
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
    const [comments, setComments] = useState<ProductComment[]>([
        {
            id: 1,
            user: "Sarah M.",
            text: "Love this! The quality looks amazing 😍",
            timestamp: "2h ago",
        },
        {
            id: 2,
            user: "Mike R.",
            text: "Perfect for summer! How's the fit?",
            timestamp: "5h ago",
        },
    ]);

    useEffect(() => {
        if (data) {
            setActions({
                liked: data.user_action === 'like',
                disliked: data.user_action === 'dislike',
                saved: data.is_bookmarked,
            });
        }
    }, [data]);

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

    const addComment = () => {
        if (commentText.trim()) {
            const newComment: ProductComment = {
                id: comments.length + 1,
                user: "You",
                text: commentText.trim(),
                timestamp: "now",
            };
            setComments([newComment, ...comments]);
            setCommentText("");
        }
    };

    return (
        <Box flex={1} backgroundColor="background">
            <ScrollView showsVerticalScrollIndicator={false}>
                <Box>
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
                </Box>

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

                <Box
                    height={1}
                    backgroundColor="border"
                    marginHorizontal="l"
                    marginVertical="m"
                />

                <Box paddingHorizontal="l" paddingBottom="l">
                    <Text variant="body" fontWeight="600" marginBottom="m">
                        More like this
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {[1, 2, 3, 4, 5].map((item) => (
                            <TouchableOpacity key={item} style={{ marginRight: 12 }}>
                                <Box width={140}>
                                    <Box
                                        backgroundColor="muted"
                                        borderRadius="m"
                                        overflow="hidden"
                                        style={{ aspectRatio: 0.75 }}
                                        marginBottom="s"
                                    >
                                        <Image
                                            source={{ uri: `${IMAGE_CDN}${product.Images?.[0] || ''}` }}
                                            style={{ width: "100%", height: "100%" }}
                                            resizeMode="cover"
                                        />
                                    </Box>
                                    <Text variant="caption" numberOfLines={2} marginBottom="xs">
                                        Similar Product {item}
                                    </Text>
                                    <Text variant="caption" color="primary" fontWeight="600">
                                        $29.99
                                    </Text>
                                </Box>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </Box>

                <Box
                    height={1}
                    backgroundColor="border"
                    marginHorizontal="l"
                    marginVertical="m"
                />

                <Box paddingHorizontal="l" paddingBottom="xl">
                    <Text variant="body" fontWeight="600" marginBottom="m">
                        Comments {comments.length}
                    </Text>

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
                                placeholder="Add a comment..."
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

                    {comments.slice(0, 2).map((comment) => (
                        <Box key={comment.id} marginBottom="m">
                            <Box flexDirection="row" alignItems="center" marginBottom="xs">
                                <Text variant="body" fontWeight="600" marginRight="s">
                                    {comment.user}
                                </Text>
                                <Text variant="caption" color="mutedForeground">
                                    {comment.timestamp}
                                </Text>
                            </Box>
                            <Text variant="body" color="foreground">
                                {comment.text}
                            </Text>
                        </Box>
                    ))}

                    {comments.length > 2 && (
                        <TouchableOpacity>
                            <Box
                                flexDirection="row"
                                alignItems="center"
                                paddingVertical="s"
                                marginTop="s"
                            >
                                <Ionicons
                                    name="chevron-down"
                                    size={16}
                                    color={theme.colors.primary}
                                    style={{ marginRight: 8 }}
                                />
                                <Text variant="body" color="primary">
                                    Show {comments.length - 2} more comments
                                </Text>
                            </Box>
                        </TouchableOpacity>
                    )}
                </Box>
            </ScrollView>
        </Box>
    );
}
