import { Platform } from "react-native";
import React, { useState, useEffect, useCallback, memo } from "react";
import {
  Image,
  TouchableOpacity,
  TextInput,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Ionicons } from "@expo/vector-icons";
import useSWR from "swr";
import useSWRInfinite from "swr/infinite";
import DOMPurify from "dompurify";

import { WebView } from "react-native-webview";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { IMAGE_CDN } from "@/utils/cfg";
import http from "@/utils/http";
import {
  ProductDetailsResponse,
  CommentsResponse,
  Comment,
  Product,
} from "@/types/api";
import ProductSkeleton from "@/components/skeletons/product_skeleton";
import CommentItem from "@/components/comment-item";

const ProductCarousel = memo(
  ({
    images,
    width,
    height,
    isDesktop,
  }: {
    images?: string[];
    width: number;
    height: number;
    isDesktop: boolean;
  }) => {
    if (!images?.length) return null;
    return (
      <Box
        height={height}
        width={width}
        marginTop={isDesktop ? "l" : "none"}
        borderRadius={isDesktop ? "l" : "none"}
        overflow="hidden"
      >
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator>
          {images.map((img, i) => (
            <Box key={i} width={width} height="100%" backgroundColor="card">
              <Image
                source={{ uri: `${IMAGE_CDN}${img}` }}
                style={{ width: "100%", height: "100%" }}
                resizeMode="contain"
              />
            </Box>
          ))}
        </ScrollView>
      </Box>
    );
  },
);

const ActionButtons = memo(
  ({ actions, onAction }: { actions: any; onAction: (type: any) => void }) => {
    const theme = useTheme<Theme>();
    const buttons = [
      {
        type: "liked",
        icon: actions.liked ? "heart" : "heart-outline",
        color: "primary",
        active: actions.liked,
      },
      {
        type: "disliked",
        icon: actions.disliked ? "thumbs-down" : "thumbs-down-outline",
        color: "destructive",
        active: actions.disliked,
      },
      {
        type: "saved",
        icon: actions.saved ? "bookmark" : "bookmark-outline",
        color: "primary",
        active: actions.saved,
      },
    ];

    return (
      <Box
        flexDirection="row"
        justifyContent="space-around"
        paddingVertical="xl"
      >
        {buttons.map((btn) => (
          <TouchableOpacity key={btn.type} onPress={() => onAction(btn.type)}>
            <Box
              width={56}
              height={56}
              borderRadius="full"
              backgroundColor={btn.active ? (btn.color as any) : "card"}
              justifyContent="center"
              alignItems="center"
            >
              <Ionicons
                name={btn.icon as any}
                size={24}
                color={btn.active ? "white" : theme.colors.foreground}
              />
            </Box>
          </TouchableOpacity>
        ))}
      </Box>
    );
  },
);

const ProductInfo = memo(({ p }: { p: Product }) => {
  const clean = DOMPurify.sanitize(p.Desc || "");
  const theme = useTheme<Theme>();

  return (
    <Box paddingHorizontal="l">
      {p.Brand && (
        <Text
          variant="body"
          color="primary"
          fontWeight="700"
          textTransform="uppercase"
        >
          {p.Brand}
        </Text>
      )}
      <Text variant="subheader" marginBottom="s">
        {p.Title}
      </Text>
      <Box flexDirection="row" alignItems="center" marginBottom="l">
        <Text variant="header" color="primary" marginRight="m">
          {p.Currency} {p.Price}
        </Text>
        <Box backgroundColor="secondary" px="m" py="xs" borderRadius="m">
          <Text variant="caption" fontWeight="600">
            {p.Category}
          </Text>
        </Box>
      </Box>
      <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
        {[
          { label: "Fabric", val: p.Fabric },
          { label: "Fit", val: p.Fit },
          { label: "Gender", val: p.Gender },
          { label: "Color", val: p.Color },
        ]
          .filter((i) => i.val)
          .map((item) => (
            <Box
              key={item.label}
              backgroundColor="card"
              p="m"
              borderRadius="m"
              flexBasis="48%"
            >
              <Text variant="caption" color="mutedForeground">
                {item.label}
              </Text>
              <Text variant="body" fontWeight="500">
                {item.val}
              </Text>
            </Box>
          ))}
      </Box>
      {p.Desc && (
        <Box backgroundColor="card" p="m" borderRadius="m" marginBottom="l">
          <Text variant="body" fontWeight="600" marginBottom="xs">
            Description
          </Text>
          {Platform.OS === "web" ? (
            <div
              style={{
                color: theme.colors.foreground,
                fontSize: theme.textVariants.body.fontSize || 16,
                lineHeight: 1.6,
                fontFamily: 'system-ui, -apple-system, sans-serif',
              }}
              dangerouslySetInnerHTML={{ __html: clean }}
            />
          ) : (
            <WebView source={{ html: clean }} />
          )}
        </Box>
      )}
    </Box>
  );
});

const CommentInputArea = memo(
  ({
    onSend,
    replyTo,
    onCancelReply,
  }: {
    onSend: (text: string) => void;
    replyTo: number | null;
    onCancelReply: () => void;
  }) => {
    const theme = useTheme<Theme>();
    const [txt, setTxt] = useState("");
    const [h, setH] = useState(44);

    return (
      <Box paddingHorizontal="l" paddingBottom="l">
        {replyTo && (
          <Box
            flexDirection="row"
            justifyContent="space-between"
            p="s"
            backgroundColor="accent"
            borderRadius="s"
            mb="s"
          >
            <Text variant="caption" color="primary">
              Replying...
            </Text>
            <TouchableOpacity onPress={onCancelReply}>
              <Ionicons name="close" size={16} color={theme.colors.primary} />
            </TouchableOpacity>
          </Box>
        )}
        <Box flexDirection="row" alignItems="flex-end" gap="s">
          <Box
            flex={1}
            backgroundColor="card"
            borderRadius="l"
            px="m"
            borderWidth={1}
            borderColor="border"
            style={{ height: h, justifyContent: "center" }}
          >
            <TextInput
              value={txt}
              onChangeText={setTxt}
              multiline
              onContentSizeChange={(e) =>
                setH(
                  Math.max(
                    44,
                    Math.min(120, e.nativeEvent.contentSize.height + 16),
                  ),
                )
              }
              placeholder="Add a comment..."
              style={{ color: theme.colors.foreground, fontSize: 16 }}
            />
          </Box>
          <TouchableOpacity
            onPress={() => {
              onSend(txt);
              setTxt("");
            }}
            disabled={!txt.trim()}
          >
            <Box
              backgroundColor={txt.trim() ? "primary" : "muted"}
              width={44}
              height={44}
              borderRadius="full"
              justifyContent="center"
              alignItems="center"
            >
              <Ionicons name="arrow-up" size={20} color="white" />
            </Box>
          </TouchableOpacity>
        </Box>
      </Box>
    );
  },
);

export default function ProductDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width: windowWidth } = useWindowDimensions();
  const [actions, setActions] = useState({
    liked: false,
    disliked: false,
    saved: false,
  });
  const [replyTo, setReplyTo] = useState<number | null>(null);

  const { data, mutate: mutateProduct } = useSWR<ProductDetailsResponse>(
    id ? `/product/${id}` : null,
  );
  const {
    data: commentPages,
    mutate: mutateComments,
    size,
    setSize,
    isValidating,
  } = useSWRInfinite<CommentsResponse>((idx, prev) =>
    prev && !prev.next ? null : `/product/${id}/comments?page=${idx + 1}`,
  );

  useEffect(() => {
    if (data)
      setActions({
        liked: data.user_action === "like",
        disliked: data.user_action === "dislike",
        saved: data.is_bookmarked,
      });
  }, [data]);

  const handleAction = useCallback(
    async (type: "liked" | "disliked" | "saved") => {
      if (!data) return;
      setActions((prev) => ({
        ...prev,
        [type]: !prev[type],
        ...(type === "liked" && prev.disliked ? { disliked: false } : {}),
        ...(type === "disliked" && prev.liked ? { liked: false } : {}),
      }));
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
        mutateProduct();
      } catch {
        /* Rollback logic here if needed */
      }
    },
    [data, mutateProduct],
  );

  const handleCommentSubmit = useCallback(
    async (text: string) => {
      if (!data) return;
      await http.post("/comment", {
        product_id: data.product.ID,
        text,
        parent_id: replyTo,
      });
      setReplyTo(null);
      mutateComments();
    },
    [data, replyTo, mutateComments],
  );

  const renderComment = useCallback(
    (c: Comment, level = 0) => (
      <CommentItem
        key={c.ID}
        comment={c}
        level={level}
        onReplyPress={setReplyTo}
        renderComment={renderComment}
      />
    ),
    [],
  );

  if (!data) return <ProductSkeleton />;

  const isDesktop = windowWidth > 768;
  const comments = commentPages?.flatMap((p) => p.comments) ?? [];

  return (
    <Box flex={1} backgroundColor="background">
      <FlashList
        data={comments}
        keyExtractor={(item) => item.ID.toString()}
        onEndReached={() =>
          !isValidating && commentPages?.[size - 1]?.next && setSize(size + 1)
        }
        renderItem={({ item }) => (
          <Box width="100%" alignItems="center">
            <Box width="100%" style={{ maxWidth: 800 }}>
              {renderComment(item)}
            </Box>
          </Box>
        )}
        ListHeaderComponent={
          <Box alignItems="center" width="100%">
            <ProductCarousel
              images={data.product.Images}
              width={isDesktop ? 500 : windowWidth}
              height={isDesktop ? 650 : (isDesktop ? 500 : windowWidth) * 1.35}
              isDesktop={isDesktop}
            />
            <Box width="100%" style={{ maxWidth: 800 }}>
              <ActionButtons actions={actions} onAction={handleAction} />
              <ProductInfo p={data.product} />
              <Text variant="subheader" px="l" mb="m">
                Comments ({commentPages?.[0]?.total || 0})
              </Text>
              <CommentInputArea
                onSend={handleCommentSubmit}
                replyTo={replyTo}
                onCancelReply={() => setReplyTo(null)}
              />
            </Box>
          </Box>
        }
      />
    </Box>
  );
}
