import React, { useState, useCallback, memo } from "react";
import {
  TouchableOpacity,
  TextInput,
  ScrollView,
  useWindowDimensions,
  Share,
  Platform,
  Linking,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import PagerView from "react-native-pager-view";
import { Image } from "expo-image";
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
import { ProductDetailsResponse, CommentsResponse, Comment, Product } from "@/types/api";
import ProductSkeleton from "@/components/skeletons/product-skeleton";
import CommentItem from "@/components/comment-item";
import RenderHtml from "@/components/render-html";
import { ErrorHandler } from "@/components/errors";
import { ShadowBox } from "@/components/ui/shadow-box";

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
    const [activeIndex, setActiveIndex] = useState(0);
    if (!images?.length) return null;

    return (
      <Box
        height={height}
        width={width}
        marginTop={isDesktop ? "l" : "none"}
        borderRadius={isDesktop ? "l" : "none"}
        overflow="hidden"
        position="relative"
      >
        {Platform.OS === "web" ? (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={(e) => {
              const offset = e.nativeEvent.contentOffset.x;
              setActiveIndex(Math.round(offset / width));
            }}
            scrollEventThrottle={16}
          >
            {images.map((img, i) => (
              <Box key={i} width={width} height="100%" backgroundColor="card">
                <Image
                  source={`${IMAGE_CDN}${img}`}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="contain"
                  transition={200}
                />
              </Box>
            ))}
          </ScrollView>
        ) : (
          <PagerView
            style={{ flex: 1 }}
            initialPage={0}
            onPageSelected={(e) => setActiveIndex(e.nativeEvent.position)}
          >
            {images.map((img, i) => (
              <Box key={i} width={width} height="100%" backgroundColor="card">
                <Image
                  source={`${IMAGE_CDN}${img}`}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="contain"
                  transition={200}
                />
              </Box>
            ))}
          </PagerView>
        )}

        {/* Dot Indicator */}
        {images.length > 1 && (
          <Box
            position="absolute"
            bottom={16}
            left={0}
            right={0}
            flexDirection="row"
            justifyContent="center"
            alignItems="center"
            gap="s"
          >
            {images.map((_, i) => (
              <Box
                key={i}
                width={i === activeIndex ? 12 : 8}
                height={8}
                borderRadius="full"
                backgroundColor={i === activeIndex ? "primary" : "white"}
                style={{
                  opacity: i === activeIndex ? 1 : 0.5,
                  borderWidth: 1,
                  borderColor: "rgba(0,0,0,0.1)",
                }}
              />
            ))}
          </Box>
        )}
      </Box>
    );
  },
);
ProductCarousel.displayName = "ProductCarousel";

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
  }: {
    actions: ProductActions;
    onAction: (type: ActionType) => void;
    onShare: () => void;
    onAIChat: () => void;
  }) => {
    const theme = useTheme<Theme>();

    return (
      <Box paddingHorizontal="l" paddingVertical="l" testID="action-buttons">
        {/* Main Action Buttons Row */}
        <Box
          flexDirection="row"
          justifyContent="space-between"
          alignItems="center"
          marginBottom="l"
        >
          {/* Left side - Like/Dislike/Save */}
          <Box flexDirection="row" gap="m">
            <TouchableOpacity onPress={() => onAction("liked")}>
              <Box
                width={56}
                height={56}
                borderRadius="full"
                backgroundColor={actions.liked ? "primary" : "card"}
                justifyContent="center"
                alignItems="center"
                borderWidth={1}
                borderColor={actions.liked ? "primary" : "border"}
              >
                <MaterialIcons
                  name={actions.liked ? "favorite" : "favorite-border"}
                  size={24}
                  color={actions.liked ? "white" : theme.colors.foreground}
                />
              </Box>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => onAction("disliked")}>
              <Box
                width={56}
                height={56}
                borderRadius="full"
                backgroundColor={actions.disliked ? "destructive" : "card"}
                justifyContent="center"
                alignItems="center"
                borderWidth={1}
                borderColor={actions.disliked ? "destructive" : "border"}
              >
                <MaterialIcons
                  name={actions.disliked ? "thumb-down" : "thumb-down-off-alt"}
                  size={24}
                  color={actions.disliked ? "white" : theme.colors.foreground}
                />
              </Box>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => onAction("saved")}>
              <Box
                width={56}
                height={56}
                borderRadius="full"
                backgroundColor={actions.saved ? "primary" : "card"}
                justifyContent="center"
                alignItems="center"
                borderWidth={1}
                borderColor={actions.saved ? "primary" : "border"}
              >
                <MaterialIcons
                  name={actions.saved ? "bookmark" : "bookmark-border"}
                  size={24}
                  color={actions.saved ? "white" : theme.colors.foreground}
                />
              </Box>
            </TouchableOpacity>
          </Box>

          {/* Right side - Share */}
          <TouchableOpacity onPress={onShare}>
            <Box
              width={56}
              height={56}
              borderRadius="full"
              backgroundColor="card"
              justifyContent="center"
              alignItems="center"
              borderWidth={1}
              borderColor="border"
            >
              <MaterialIcons name="share" size={24} color={theme.colors.foreground} />
            </Box>
          </TouchableOpacity>
        </Box>

        {/* AI Chat Button - Redesigned */}
        <TouchableOpacity onPress={onAIChat}>
          <ShadowBox padding="none" offset={3}>
            <Box
              backgroundColor="card"
              paddingVertical="m"
              paddingHorizontal="l"
              borderRadius="xl"
              flexDirection="row"
              alignItems="center"
              justifyContent="center"
            >
              <Box
                backgroundColor="primary"
                width={32}
                height={32}
                borderRadius="full"
                justifyContent="center"
                alignItems="center"
                marginRight="m"
              >
                <MaterialIcons name="auto-awesome" size={18} color="white" />
              </Box>
              <Box flex={1}>
                <Text variant="body" fontWeight="700" color="foreground">
                  Ask AI about this product
                </Text>
                <Text variant="caption" color="mutedForeground" marginTop="xs">
                  Get styling tips, size advice & more
                </Text>
              </Box>
              <MaterialIcons name="arrow-forward" size={20} color={theme.colors.primary} />
            </Box>
          </ShadowBox>
        </TouchableOpacity>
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

  return (
    <Box paddingHorizontal="l">
      {p.Brand && (
        <Text variant="body" color="primary" fontWeight="700" textTransform="uppercase">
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
        <Box backgroundColor="muted" px="m" py="xs" borderRadius="m">
          <Text variant="caption" fontWeight="600" color="foreground">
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
            <Box key={item.label} backgroundColor="card" p="m" borderRadius="m" flexBasis="48%">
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

      {p.URL && (
        <TouchableOpacity onPress={handleOpenURL}>
          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="center"
            padding="m"
            borderWidth={1}
            borderColor="border"
            borderRadius="m"
            marginBottom="l"
            backgroundColor="card"
          >
            <MaterialIcons name="open-in-new" size={18} color={theme.colors.primary} />
            <Text variant="body" color="primary" fontWeight="600" marginLeft="s">
              View on Seller&apos;s Site
            </Text>
          </Box>
        </TouchableOpacity>
      )}
    </Box>
  );
});
ProductInfo.displayName = "ProductInfo";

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
            borderWidth={3}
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
          <Box flex={1} position="relative" marginBottom="s" marginRight="s">
            <Box
              position="absolute"
              top={3}
              left={3}
              right={-3}
              bottom={-3}
              backgroundColor={isFocused ? "primary" : "shadow"}
              borderRadius="s"
            />
            <Box
              backgroundColor="input"
              borderRadius="s"
              borderWidth={3}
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
                  setH(Math.max(48, Math.min(120, e.nativeEvent.contentSize.height + 20)))
                }
                placeholder="Add a comment..."
                placeholderTextColor={theme.colors.mutedForeground}
                style={[
                  {
                    color: theme.colors.foreground,
                    fontSize: 16,
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    height: h,
                    fontFamily: "Poppins_500Medium",
                  },
                  Platform.select({
                    web: { outlineStyle: "none" } as never,
                  }),
                ]}
              />
            </Box>
          </Box>
          <TouchableOpacity
            onPress={() => {
              onSend(txt);
              setTxt("");
            }}
            disabled={!txt.trim()}
          >
            <ShadowBox
              padding="none"
              offset={txt.trim() ? 3 : 0}
              backgroundColor={txt.trim() ? "primary" : "muted"}
              borderColor="border"
            >
              <Box width={48} height={48} justifyContent="center" alignItems="center">
                <MaterialIcons
                  name="arrow-upward"
                  size={24}
                  color={txt.trim() ? "white" : theme.colors.foreground}
                />
              </Box>
            </ShadowBox>
          </TouchableOpacity>
        </Box>
      </Box>
    );
  },
);
CommentInputArea.displayName = "CommentInputArea";

export default function ProductDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width: windowWidth } = useWindowDimensions();
  const [replyTo, setReplyTo] = useState<number | null>(null);

  const {
    data,
    error,
    isLoading,
    mutate: mutateProduct,
  } = useSWR<ProductDetailsResponse>(id ? `/product/${id}` : null);

  const [actions, setActions] = useState<ProductActions>({
    liked: false,
    disliked: false,
    saved: false,
  });

  const [initializedId, setInitializedId] = useState<string | null>(null);

  if (data && initializedId !== id) {
    setInitializedId(id || null);
    setActions({
      liked: data.user_action === "like",
      disliked: data.user_action === "dislike",
      saved: data.is_bookmarked,
    });
  }

  const {
    data: commentPages,
    mutate: mutateComments,
    size,
    setSize,
    isValidating,
  } = useSWRInfinite<CommentsResponse>((idx, prev) =>
    prev && !prev.next ? null : `/product/${id}/comments?page=${idx + 1}`,
  );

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
      } catch (err) {
        console.error("Action failed:", err);
        setActions(prevActions);
      }
    },
    [data, actions, mutateProduct, setActions],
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
      } catch (err) {
        console.error("Comment submission failed:", err);
      }
    },
    [data, replyTo, mutateComments],
  );

  const handleShare = useCallback(async () => {
    if (!data?.product) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const shareUrl = `https://web.trytokio.in/product/${data.product.ID}`;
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

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: "/spotlight",
      params: {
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

  const renderComment = (c: Comment, level = 0) => (
    <CommentItem
      key={c.ID}
      comment={c}
      level={level}
      onReplyPress={setReplyTo}
      renderComment={renderComment}
    />
  );

  if (error) {
    return <ErrorHandler error={error} onBack={() => router.back()} />;
  }

  if (isLoading && !data) return <ProductSkeleton />;

  const isDesktop = windowWidth > 768;
  const comments = commentPages?.flatMap((p) => p?.comments ?? []) ?? [];

  return (
    <Box flex={1} backgroundColor="background">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "padding"}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        <FlashList
          data={comments}
          keyExtractor={(item) => item.ID.toString()}
          keyboardDismissMode="on-drag"
          onEndReached={() => !isValidating && commentPages?.[size - 1]?.next && setSize(size + 1)}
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
                  onAIChat={handleAIChat}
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
      </KeyboardAvoidingView>
    </Box>
  );
}
