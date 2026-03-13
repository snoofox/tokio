import React, { useState, useCallback, memo } from "react";
import {
  TouchableOpacity,
  TextInput,
  useWindowDimensions,
  Share,
  Platform,
  Linking,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams, router } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import http from "@/utils/http";
import { ProductDetailsResponse, CommentsResponse, Comment, Product } from "@/types/api";
import ProductSkeleton from "@/components/skeletons/product-skeleton";
import CommentItem from "@/components/comment-item";
import RenderHtml from "@/components/render-html";
import { ErrorHandler } from "@/components/errors";
import { ShadowBox } from "@/components/ui/shadow-box";
import { ProductCarousel } from "@/components/carousel/product-carousel";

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
    onTryOn,
  }: {
    actions: ProductActions;
    onAction: (type: ActionType) => void;
    onShare: () => void;
    onAIChat: () => void;
    onTryOn: () => void;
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
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                onAction("liked");
              }}
            >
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

            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                onAction("disliked");
              }}
            >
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

            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                onAction("saved");
              }}
            >
              <Box
                width={56}
                height={56}
                borderRadius="full"
                backgroundColor={actions.saved ? "secondary" : "card"}
                justifyContent="center"
                alignItems="center"
                borderWidth={1}
                borderColor={actions.saved ? "secondary" : "border"}
              >
                <MaterialIcons
                  name={actions.saved ? "bookmark" : "bookmark-border"}
                  size={24}
                  color={actions.saved ? "black" : theme.colors.foreground}
                />
              </Box>
            </TouchableOpacity>
          </Box>

          {/* Right side - Share */}
          <TouchableOpacity
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onShare();
            }}
          >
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

        <Box flexDirection="row" gap="m">
          <TouchableOpacity
            style={{ flex: 1 }}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              onTryOn();
            }}
          >
            <Box
              paddingVertical="m"
              paddingHorizontal="m"
              borderRadius="m"
              flexDirection="row"
              alignItems="center"
              justifyContent="center"
              borderWidth={2}
              backgroundColor="secondary"
            >
              <MaterialIcons name="auto-fix-high" size={20} color="black" />
              <Text variant="body" fontWeight="700" color="black" marginLeft="s">
                Try-On
              </Text>
            </Box>
          </TouchableOpacity>

          <TouchableOpacity
            style={{ flex: 1 }}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              onAIChat();
            }}
          >
            <Box
              paddingVertical="m"
              paddingHorizontal="m"
              borderRadius="m"
              flexDirection="row"
              alignItems="center"
              justifyContent="center"
              borderWidth={2}
              backgroundColor="primary"
            >
              <MaterialIcons name="auto-awesome" size={20} color="white" />
              <Text variant="body" fontWeight="700" color="white" marginLeft="s">
                Ask AI
              </Text>
            </Box>
          </TouchableOpacity>
        </Box>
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
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      Linking.openURL(p.URL);
    }
  };

  const handlePriceHistory = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: "/(tabs)/product/[id]/price-history",
      params: {
        id: p.ID,
        title: p.Title,
        currentPrice: p.Price,
        currency: p.Currency,
      },
    });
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

      <TouchableOpacity onPress={handlePriceHistory}>
        <Box
          flexDirection="row"
          alignItems="center"
          padding="m"
          backgroundColor="card"
          borderRadius="m"
          marginBottom="l"
        >
          <Box
            width={40}
            height={40}
            borderRadius="full"
            backgroundColor="accent"
            justifyContent="center"
            alignItems="center"
            marginRight="m"
          >
            <MaterialIcons name="trending-down" size={24} color={theme.colors.primary} />
          </Box>
          <Box flex={1}>
            <Text variant="body" fontWeight="700">
              Price Tracking
            </Text>
            <Text variant="caption" color="mutedForeground">
              View price history and insights
            </Text>
          </Box>
          <MaterialIcons name="chevron-right" size={24} color={theme.colors.mutedForeground} />
        </Box>
      </TouchableOpacity>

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
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onCancelReply();
              }}
            >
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
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
  const theme = useTheme<Theme>();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [replyTo, setReplyTo] = useState<number | null>(null);

  const {
    data,
    error,
    isLoading,
    refetch: refetchProduct,
  } = useQuery<ProductDetailsResponse>({
    queryKey: [`/product/${id}`],
    enabled: !!id,
  });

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
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch: refetchComments,
  } = useInfiniteQuery<CommentsResponse>({
    queryKey: [`/product/${id}/comments`],
    queryFn: async ({ pageParam = 1 }) => {
      const res = await http.get(`/product/${id}/comments?page=${pageParam}`);
      return res.data;
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.next ? allPages.length + 1 : undefined;
    },
    enabled: !!id,
  });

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
        queryClient.invalidateQueries({ queryKey: [`/product/${id}`] });
      } catch (err) {
        console.error("Action failed:", err);
        setActions(prevActions);
      }
    },
    [data, actions, id, queryClient, setActions],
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
        queryClient.invalidateQueries({ queryKey: [`/product/${id}/comments`] });
      } catch (err) {
        console.error("Comment submission failed:", err);
      }
    },
    [data, replyTo, id, queryClient],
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
      pathname: "/(tabs)/spotlight",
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

  const handleTryOn = useCallback(() => {
    if (!data?.product) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: "/(tabs)/product/[id]/try-on",
      params: {
        productId: data.product.ID,
        productImage: data.product.Images?.[0],
        productTitle: data.product.Title,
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
  const comments = commentPages?.pages?.flatMap((p) => p?.comments ?? []) ?? [];

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right", "bottom"]}
    >
      <Box flex={1} backgroundColor="background">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "padding"}
          style={{ flex: 1 }}
          keyboardVerticalOffset={Platform.OS === "ios" ? insets.bottom + 90 : 0}
        >
          <FlashList
            data={comments}
            keyExtractor={(item) => item.ID.toString()}
            keyboardDismissMode="on-drag"
            onEndReached={() => {
              if (hasNextPage && !isFetchingNextPage) {
                fetchNextPage();
              }
            }}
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
                    onTryOn={handleTryOn}
                  />
                  <ProductInfo p={data?.product} />
                  <Text variant="subheader" px="l" mb="m">
                    Comments ({commentPages?.pages?.[0]?.total || 0})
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
    </SafeAreaView>
  );
}
