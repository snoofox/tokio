import React, { useState, useEffect, useCallback, memo } from "react";
import {
  Image,
  TouchableOpacity,
  TextInput,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams, router } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import useSWR from "swr";
import useSWRInfinite from "swr/infinite";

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
import RenderHtml from "@/components/render-html";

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
  }: {
    actions: ProductActions;
    onAction: (type: ActionType) => void;
    onShare: () => void;
  }) => {
    const theme = useTheme<Theme>();
    const buttons: Array<{
      type: ActionType;
      icon: keyof typeof MaterialIcons.glyphMap;
      color: keyof Theme["colors"];
      active: boolean;
    }> = [
        {
          type: "liked",
          icon: actions.liked ? "favorite" : "favorite-border",
          color: "primary",
          active: actions.liked,
        },
        {
          type: "disliked",
          icon: actions.disliked ? "thumb-down" : "thumb-down-off-alt",
          color: "destructive",
          active: actions.disliked,
        },
        {
          type: "saved",
          icon: actions.saved ? "bookmark" : "bookmark-border",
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
              backgroundColor={btn.active ? btn.color : "card"}
              justifyContent="center"
              alignItems="center"
            >
              <MaterialIcons
                name={btn.icon}
                size={24}
                color={btn.active ? "white" : theme.colors.foreground}
              />
            </Box>
          </TouchableOpacity>
        ))}
        <TouchableOpacity onPress={onShare}>
          <Box
            width={56}
            height={56}
            borderRadius="full"
            backgroundColor="card"
            justifyContent="center"
            alignItems="center"
          >
            <MaterialIcons
              name="share"
              size={24}
              color={theme.colors.foreground}
            />
          </Box>
        </TouchableOpacity>
      </Box>
    );
  },
);

const ProductInfo = memo(({ p }: { p?: Product }) => {
  if (!p) return null;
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
          <RenderHtml html={p.Desc} />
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
    const [h, setH] = useState(48);
    const [isFocused, setIsFocused] = useState(false);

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
            borderWidth={2}
            borderColor="border"
          >
            <Text variant="caption" color="primary" fontWeight="700">
              Replying...
            </Text>
            <TouchableOpacity onPress={onCancelReply}>
              <MaterialIcons name="close" size={16} color={theme.colors.primary} />
            </TouchableOpacity>
          </Box>
        )}
        <Box flexDirection="row" alignItems="flex-end" gap="s">
          <Box
            flex={1}
            backgroundColor="input"
            borderRadius="s"
            borderWidth={2}
            borderColor={isFocused ? "primary" : "border"}
            style={{
              minHeight: 48,
              justifyContent: "center",
            }}
          >
            <TextInput
              value={txt}
              onChangeText={setTxt}
              multiline
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              onContentSizeChange={(e) =>
                setH(
                  Math.max(
                    48,
                    Math.min(120, e.nativeEvent.contentSize.height + 20),
                  ),
                )
              }
              placeholder="Add a comment..."
              placeholderTextColor={theme.colors.mutedForeground}
              style={{
                color: theme.colors.foreground,
                fontSize: 16,
                paddingHorizontal: 16,
                paddingVertical: 12,
                height: h,
                outlineStyle: "none",
              } as any}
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
              width={48}
              height={48}
              borderRadius="s"
              borderWidth={2}
              borderColor="border"
              justifyContent="center"
              alignItems="center"
            >
              <MaterialIcons
                name="arrow-upward"
                size={24}
                color={theme.colors.primaryForeground}
              />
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
  const [actions, setActions] = useState<ProductActions>({
    liked: false,
    disliked: false,
    saved: false,
  });
  const [replyTo, setReplyTo] = useState<number | null>(null);

  const { data, error, mutate: mutateProduct } = useSWR<ProductDetailsResponse>(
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
      if (!data?.product) return;
      
      const prevActions = { ...actions };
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
        setActions(prevActions);
      }
    },
    [data, actions, mutateProduct],
  );

  const handleCommentSubmit = useCallback(
    async (text: string) => {
      if (!data?.product) return;
      try {
        await http.post("/comment", {
          product_id: data.product.ID,
          text,
          parent_id: replyTo,
        });
        setReplyTo(null);
        mutateComments();
      } catch {
      }
    },
    [data, replyTo, mutateComments],
  );

  const handleShare = useCallback(() => {
    if (!data?.product) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: "/spotlight",
      params: {
        sharedProduct: JSON.stringify({
          id: data.product.ID,
          title: data.product.Title,
          price: data.product.Price,
          category: data.product.Category,
          image: data.product.Images?.[0],
          fabric: data.product.Fabric,
          desc: data.product.Desc,
        }),
      },
    });
  }, [data]);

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

  if (error) {
    return (
      <Box flex={1} justifyContent="center" alignItems="center" backgroundColor="background">
        <Text variant="body" color="destructive">Product not found or error occurred.</Text>
      </Box>
    );
  }

  if (!data) return <ProductSkeleton />;

  const isDesktop = windowWidth > 768;
  const comments = commentPages?.flatMap((p) => p?.comments ?? []) ?? [];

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
              images={data?.product?.Images}
              width={isDesktop ? 500 : windowWidth}
              height={isDesktop ? 650 : (isDesktop ? 500 : windowWidth) * 1.35}
              isDesktop={isDesktop}
            />
            <Box width="100%" style={{ maxWidth: 800 }}>
              <ActionButtons
                actions={actions}
                onAction={handleAction}
                onShare={handleShare}
              />
              <ProductInfo p={data?.product} />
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