import React, { useState, useCallback, memo, useMemo } from "react";
import {
  TouchableOpacity,
  Share,
  Platform,
  Linking,
  RefreshControl,
  ScrollView,
  TextInput,
  StyleSheet,
  View,
} from "react-native";
import { useLayout } from "@/hooks/use-layout";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams, router } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { useInfiniteQuery, useQueryClient, useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import http from "@/libs/http";
import { APP_URL } from "@/utils/cfg";
import { ProductDetailsResponse, CommentsResponse, Comment, Product } from "@/types/api";
import { Shimmer } from "@/components/ui/shimmer";
import RenderHtml from "@/components/ui/html";
import { ErrorHandler } from "@/components/errors";
import { ProductCarousel } from "@/components/carousel/product-carousel";
import { DesktopContainer } from "@/components/ui/container";
import { Avatar } from "@/components/ui/avatar";
import * as Haptics from "expo-haptics";
import { toast } from "@/libs/toast";

type IconName = React.ComponentProps<typeof MaterialIcons>["name"];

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
        <Box flexDirection="row" gap="m" marginBottom="l">
          <TouchableOpacity
            style={{ flex: 1 }}
            onPress={() => {
              onTryOn();
            }}
          >
            <Box backgroundColor="secondary" padding="m" borderRadius="m">
              <Box flexDirection="row" alignItems="center" justifyContent="center" gap="s">
                <MaterialIcons name="auto-fix-high" size={18} color="black" />
                <Text variant="buttonLabel" color="black" fontSize={13} letterSpacing={0.5}>
                  TRY-ON
                </Text>
              </Box>
            </Box>
          </TouchableOpacity>

          <TouchableOpacity
            style={{ flex: 1 }}
            onPress={() => {
              onAIChat();
            }}
          >
            <Box backgroundColor="primary" padding="m" borderRadius="m">
              <Box flexDirection="row" alignItems="center" justifyContent="center" gap="s">
                <MaterialIcons name="auto-awesome" size={18} color="white" />
                <Text variant="buttonLabel" color="white" fontSize={13} letterSpacing={0.5}>
                  ASK AI
                </Text>
              </Box>
            </Box>
          </TouchableOpacity>
        </Box>

        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
          <Box flexDirection="row" gap="s">
            {[
              {
                type: "liked" as const,
                icon: (actions.liked ? "favorite" : "favorite-border") as IconName,
                color: actions.liked ? theme.colors.primary : theme.colors.foreground,
              },
              {
                type: "disliked" as const,
                icon: (actions.disliked ? "thumb-down" : "thumb-down-off-alt") as IconName,
                color: actions.disliked ? theme.colors.destructive : theme.colors.foreground,
              },
              {
                type: "saved" as const,
                icon: (actions.saved ? "bookmark" : "bookmark-border") as IconName,
                color: actions.saved ? theme.colors.secondary : theme.colors.foreground,
              },
            ].map((btn) => (
              <TouchableOpacity
                key={btn.type}
                onPress={() => {
                  onAction(btn.type);
                }}
              >
                <Box
                  width={48}
                  height={48}
                  borderRadius="full"
                  backgroundColor="card"
                  justifyContent="center"
                  alignItems="center"
                  borderWidth={1}
                  borderColor="muted"
                >
                  <MaterialIcons name={btn.icon} size={22} color={btn.color} />
                </Box>
              </TouchableOpacity>
            ))}
          </Box>

          <TouchableOpacity
            onPress={() => {
              onShare();
            }}
          >
            <Box
              width={48}
              height={48}
              borderRadius="full"
              backgroundColor="card"
              justifyContent="center"
              alignItems="center"
              borderWidth={1}
              borderColor="muted"
            >
              <MaterialIcons name="share" size={22} color={theme.colors.foreground} />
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
      Linking.openURL(p.URL);
    }
  };

  const handlePriceHistory = () => {
    router.push({
      pathname: "/product/[id]/price-history",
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
      <Box marginBottom="l">
        <Box
          flexDirection="row"
          alignItems="center"
          justifyContent="space-between"
          marginBottom="xs"
        >
          {p.Brand ? (
            <Text
              variant="captionBold"
              color="primary"
              textTransform="uppercase"
              letterSpacing={1.5}
              fontSize={12}
            >
              {p.Brand}
            </Text>
          ) : (
            <Box />
          )}
        </Box>
        <Text variant="subheader" fontSize={24} lineHeight={30} marginBottom="s">
          {p.Title}
        </Text>
        <Text variant="header" color="primary" fontSize={30}>
          {`${p.Currency} ${p.Price}`}
        </Text>
      </Box>

      <TouchableOpacity onPress={handlePriceHistory} activeOpacity={0.7}>
        <Box
          backgroundColor="card"
          borderRadius="m"
          padding="m"
          marginBottom="l"
          style={{
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.05,
            shadowRadius: 4,
            elevation: 1,
          }}
        >
          <Box flexDirection="row" alignItems="center">
            <Box
              width={40}
              height={40}
              borderRadius="full"
              backgroundColor="accent"
              justifyContent="center"
              alignItems="center"
              marginRight="m"
            >
              <MaterialIcons name="trending-down" size={20} color={theme.colors.primary} />
            </Box>
            <Box flex={1}>
              <Text variant="bodySemiBold" fontSize={15}>
                Price Insights
              </Text>
              <Text variant="caption" color="mutedForeground" fontSize={13}>
                History & Trends
              </Text>
            </Box>
            <MaterialIcons name="chevron-right" size={20} color={theme.colors.mutedForeground} />
          </Box>
        </Box>
      </TouchableOpacity>

      <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
        {[
          { label: "Fabric", val: p.Fabric, icon: "texture" as IconName },
          { label: "Fit", val: p.Fit, icon: "straighten" as IconName },
          { label: "Gender", val: p.Gender, icon: "person" as IconName },
          { label: "Color", val: p.Color, icon: "palette" as IconName },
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
              borderWidth={1}
              borderColor="muted"
            >
              <Box flexDirection="row" alignItems="center" gap="xs" marginBottom="xs">
                <MaterialIcons name={item.icon} size={12} color={theme.colors.mutedForeground} />
                <Text
                  variant="caption"
                  color="mutedForeground"
                  fontSize={11}
                  textTransform="uppercase"
                >
                  {item.label}
                </Text>
              </Box>
              <Text variant="bodySemiBold" fontSize={14}>
                {item.val}
              </Text>
            </Box>
          ))}
      </Box>

      {p.Desc && (
        <Box marginBottom="l">
          <Text
            variant="bodyBold"
            marginBottom="s"
            fontSize={16}
            textTransform="uppercase"
            letterSpacing={0.5}
          >
            The Story
          </Text>
          <Box paddingTop="s">
            <RenderHtml html={p.Desc} />
          </Box>
        </Box>
      )}

      {p.Store && (
        <Box
          marginBottom="l"
          padding="m"
          backgroundColor="card"
          borderRadius="m"
          borderWidth={1}
          borderColor="muted"
        >
          <Box
            flexDirection="row"
            alignItems="center"
            gap="m"
            marginBottom={p.Store.Flags?.length ? "s" : "none"}
          >
            {p.Store.Logo ? (
              <Image
                source={{ uri: p.Store.Logo }}
                style={{ width: 40, height: 40, borderRadius: 20 }}
                contentFit="contain"
              />
            ) : (
              <Box
                width={40}
                height={40}
                borderRadius="full"
                backgroundColor="secondary"
                justifyContent="center"
                alignItems="center"
              >
                <MaterialIcons name="store" size={20} color={theme.colors.foreground} />
              </Box>
            )}
            <Box flex={1}>
              <Text variant="bodyBold" fontSize={15}>
                {p.Store.Name || p.Store.Domain}
              </Text>
              {p.Store.Name && (
                <Text variant="caption" color="mutedForeground" fontSize={12}>
                  {p.Store.Domain}
                </Text>
              )}
            </Box>
          </Box>
          {p.Store.Flags && p.Store.Flags.length > 0 && (
            <Box flexDirection="row" flexWrap="wrap" gap="s">
              {p.Store.Flags.map((flag) => (
                <Box
                  key={flag}
                  backgroundColor="secondary"
                  paddingHorizontal="s"
                  paddingVertical="xs"
                  borderRadius="s"
                >
                  <Text variant="caption" color="foreground" fontSize={10} fontWeight="600">
                    {flag.toUpperCase()}
                  </Text>
                </Box>
              ))}
            </Box>
          )}
        </Box>
      )}

      {p.URL && (
        <TouchableOpacity onPress={handleOpenURL}>
          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="center"
            padding="m"
            backgroundColor="muted"
            borderRadius="m"
            marginBottom="xl"
          >
            <MaterialIcons name="shopping-bag" size={18} color={theme.colors.primary} />
            <Text
              variant="buttonLabel"
              color="primary"
              marginLeft="s"
              fontSize={14}
              letterSpacing={0.5}
            >
              SHOP AT STORE
            </Text>
          </Box>
        </TouchableOpacity>
      )}
    </Box>
  );
});
ProductInfo.displayName = "ProductInfo";

const CommentItem = memo(
  ({
    comment: c,
    isOwn,
    onDelete,
  }: {
    comment: Comment;
    isOwn: boolean;
    onDelete: (id: number) => void;
  }) => {
    const theme = useTheme<Theme>();
    const col = theme.colors;

    return (
      <Box paddingHorizontal="l" paddingVertical="m" flexDirection="row" gap="m">
        <Box style={[styles.avatar, { backgroundColor: col.muted }]} overflow="hidden">
          {c.User.Avatar ? (
            <Image
              source={{ uri: c.User.Avatar }}
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
            />
          ) : (
            <Avatar name={c.User.Name} size={36} />
          )}
        </Box>

        <Box flex={1}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center">
            <Box flexDirection="row" alignItems="center" gap="s">
              <Text variant="bodyBold" fontSize={13}>
                {c.User.Name}
              </Text>
              {isOwn && (
                <View style={[styles.ownBadge, { backgroundColor: col.accent }]}>
                  <Text variant="captionExtraBold" fontSize={9} color="primary" letterSpacing={0.5}>
                    YOU
                  </Text>
                </View>
              )}
            </Box>
            <Box flexDirection="row" alignItems="center" gap="s">
              <Text variant="caption" fontSize={11} color="mutedForeground">
                {new Date(c.CreatedAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })}
              </Text>
              {isOwn && (
                <TouchableOpacity onPress={() => onDelete(c.ID)} hitSlop={10}>
                  <MaterialIcons name="delete-outline" size={16} color={col.mutedForeground} />
                </TouchableOpacity>
              )}
            </Box>
          </Box>
          <Text variant="body" fontSize={14} color="foreground" lineHeight={22} marginTop="xs">
            {c.Text}
          </Text>
        </Box>
      </Box>
    );
  },
);
CommentItem.displayName = "CommentItem";

const CommentForm = memo(({ productId, onSubmit }: { productId: string; onSubmit: () => void }) => {
  const theme = useTheme<Theme>();
  const c = theme.colors;
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = useCallback(async () => {
    if (!text.trim()) return;
    setSubmitting(true);
    try {
      await http.post("/comment", { product_id: productId, text: text.trim() });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setText("");
      onSubmit();
    } catch {
      toast.error("Failed to post comment");
    } finally {
      setSubmitting(false);
    }
  }, [text, productId, onSubmit]);

  return (
    <Box
      flexDirection="row"
      alignItems="flex-end"
      gap="s"
      paddingHorizontal="l"
      paddingVertical="m"
      borderTopWidth={1}
      borderColor="border"
    >
      <Box flex={1} borderRadius="m" borderWidth={1} borderColor="border" backgroundColor="card">
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          placeholder="Write a comment…"
          placeholderTextColor={c.mutedForeground}
          style={{
            color: c.foreground,
            fontSize: 14,
            paddingHorizontal: 12,
            paddingVertical: 10,
            minHeight: 40,
            maxHeight: 120,
            fontFamily: "Poppins_400Regular",
            textAlignVertical: "top",
          }}
        />
      </Box>
      <TouchableOpacity onPress={handleSubmit} disabled={!text.trim() || submitting}>
        <View
          style={[
            styles.sendBtn,
            { backgroundColor: text.trim() && !submitting ? c.primary : c.muted },
          ]}
        >
          <MaterialIcons
            name="send"
            size={18}
            color={text.trim() && !submitting ? "white" : c.mutedForeground}
          />
        </View>
      </TouchableOpacity>
    </Box>
  );
});
CommentForm.displayName = "CommentForm";

export default function ProductDetails() {
  const theme = useTheme<Theme>();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width: windowWidth, isDesktop } = useLayout();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);

  const {
    data,
    error,
    isLoading,
    refetch: refetchProduct,
  } = useQuery<ProductDetailsResponse>({
    queryKey: [`/product/${id}`],
    enabled: !!id,
  });

  const actions: ProductActions = useMemo(
    () => ({
      liked: data?.user_action === "like",
      disliked: data?.user_action === "dislike",
      saved: data?.is_bookmarked ?? false,
    }),
    [data],
  );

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

  const { data: meData } = useQuery<{ ID: number }>({
    queryKey: ["/auth/me"],
    enabled: !!id,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetchProduct(), refetchComments()]);
    setRefreshing(false);
  }, [refetchProduct, refetchComments]);

  const handleAction = useCallback(
    async (type: "liked" | "disliked" | "saved") => {
      if (!data?.product) return;

      const previousData = queryClient.getQueryData<ProductDetailsResponse>([`/product/${id}`]);

      queryClient.setQueryData<ProductDetailsResponse>([`/product/${id}`], (old) => {
        if (!old) return old;
        return {
          ...old,
          user_action:
            type === "saved"
              ? old.user_action
              : old.user_action === (type === "liked" ? "like" : "dislike")
                ? null
                : type === "liked"
                  ? "like"
                  : "dislike",
          is_bookmarked: type === "saved" ? !old.is_bookmarked : old.is_bookmarked,
        };
      });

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
        if (previousData) {
          queryClient.setQueryData([`/product/${id}`], previousData);
        }
      }
    },
    [data, id, queryClient],
  );

  const handleCommentSubmit = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: [`/product/${id}/comments`] });
  }, [id, queryClient]);

  const handleDeleteComment = useCallback(
    async (commentId: number) => {
      try {
        await http.delete(`/comment/${commentId}`);
        queryClient.invalidateQueries({ queryKey: [`/product/${id}/comments`] });
      } catch {
        toast.error("Failed to delete comment");
      }
    },
    [id, queryClient],
  );

  const handleShare = useCallback(async () => {
    if (!data?.product) return;

    const shareUrl = `${APP_URL}/product/${data.product.ID}`;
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

    router.push({
      pathname: "/(tabs)/spotlight",
      params: {
        from: "product",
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

    router.push({
      pathname: "/product/[id]/try-on",
      params: {
        productId: data.product.ID,
        productImage: data.product.Images?.[0],
        productTitle: data.product.Title,
        fit: data.product.Fit,
        fabric: data.product.Fabric,
      },
    });
  }, [data]);

  if (error) {
    return <ErrorHandler error={error} onBack={() => router.back()} />;
  }

  if (isLoading && !data) return <Skeleton />;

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
          <DesktopContainer maxWidth={800}>
            <Box position="absolute" top={0} left={0} zIndex={10} padding="m">
              <TouchableOpacity
                onPress={() => {
                  if (router.canGoBack()) {
                    router.back();
                  } else {
                    router.replace("/home");
                  }
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Box
                  width={40}
                  height={40}
                  borderRadius="full"
                  backgroundColor="card"
                  alignItems="center"
                  justifyContent="center"
                  style={{
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: 0.1,
                    shadowRadius: 4,
                    elevation: 2,
                  }}
                >
                  <MaterialIcons name="arrow-back" size={24} color={theme.colors.foreground} />
                </Box>
              </TouchableOpacity>
            </Box>
            <FlashList
              data={commentPages?.pages?.flatMap((p) => p?.comments ?? []) ?? []}
              keyExtractor={(item) => item.ID.toString()}
              keyboardDismissMode="on-drag"
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={theme.colors.primary}
                />
              }
              onEndReached={() => {
                if (hasNextPage && !isFetchingNextPage) {
                  fetchNextPage();
                }
              }}
              renderItem={({ item }) => (
                <Box width="100%" alignItems="center">
                  <Box width="100%">
                    <CommentItem
                      comment={item}
                      isOwn={item.UserID === meData?.ID}
                      onDelete={handleDeleteComment}
                    />
                  </Box>
                </Box>
              )}
              ListHeaderComponent={
                <Box alignItems="center" width="100%">
                  <ProductCarousel
                    images={data?.product?.Images}
                    width={isDesktop ? 500 : windowWidth}
                    height={isDesktop ? 650 : windowWidth * 1.35}
                    isDesktop={isDesktop}
                  />
                  <Box width="100%">
                    <ActionButtons
                      actions={actions}
                      onAction={handleAction}
                      onShare={handleShare}
                      onAIChat={handleAIChat}
                      onTryOn={handleTryOn}
                    />
                    <ProductInfo p={data?.product} />

                    <Box
                      flexDirection="row"
                      justifyContent="space-between"
                      alignItems="center"
                      paddingHorizontal="l"
                      marginBottom="s"
                    >
                      <Text variant="subheader" fontSize={20}>
                        Comments ({commentPages?.pages?.[0]?.total ?? 0})
                      </Text>
                    </Box>
                    <CommentForm productId={id} onSubmit={handleCommentSubmit} />
                  </Box>
                </Box>
              }
              ListEmptyComponent={
                <Box alignItems="center" paddingVertical="xl">
                  <MaterialIcons
                    name="chat-bubble-outline"
                    size={48}
                    color={theme.colors.mutedForeground}
                  />
                  <Text variant="body" color="mutedForeground" marginTop="m" textAlign="center">
                    No comments yet. Be the first!
                  </Text>
                </Box>
              }
            />
          </DesktopContainer>
        </KeyboardAvoidingView>
      </Box>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  ownBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
});

function Skeleton() {
  const { isDesktop, width: w } = useLayout();
  const carouselWidth = isDesktop ? 500 : w;
  const carouselHeight = isDesktop ? 650 : w * 1.35;

  return (
    <Box flex={1} backgroundColor="background" testID="product-skeleton">
      <ScrollView showsVerticalScrollIndicator={false}>
        <Box alignItems="center" width="100%">
          {/* Image carousel skeleton */}
          <Box
            height={carouselHeight}
            width={carouselWidth}
            marginTop={isDesktop ? "l" : "none"}
            borderRadius={isDesktop ? "l" : "none"}
            overflow="hidden"
            position="relative"
          >
            <Shimmer width={carouselWidth} height={carouselHeight} />
            {/* Dot indicators skeleton */}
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
              {[0, 1, 2].map((i) => (
                <Box
                  key={i}
                  width={i === 0 ? 12 : 8}
                  height={8}
                  borderRadius="full"
                  backgroundColor="muted"
                  style={{ opacity: i === 0 ? 1 : 0.5 }}
                />
              ))}
            </Box>
          </Box>

          <Box width="100%" style={{ maxWidth: 800 }}>
            {/* Action buttons skeleton */}
            <Box
              flexDirection="row"
              justifyContent="space-between"
              alignItems="center"
              paddingHorizontal="l"
              paddingVertical="l"
            >
              <Box flexDirection="row" gap="m">
                {[1, 2, 3].map((i) => (
                  <Shimmer key={i} width={56} height={56} borderRadius={28} />
                ))}
              </Box>
              <Shimmer width={56} height={56} borderRadius={28} />
            </Box>

            {/* AI Chat button skeleton */}
            <Box paddingHorizontal="l">
              <Shimmer height={64} borderRadius={16} />
            </Box>

            {/* Product info skeleton */}
            <Box paddingHorizontal="l" paddingVertical="l">
              {/* Brand skeleton */}
              <Shimmer height={16} width={80} style={{ marginBottom: 8 }} />

              {/* Title skeleton */}
              <Shimmer height={24} width="90%" style={{ marginBottom: 12 }} />

              {/* Price and category skeleton */}
              <Box flexDirection="row" alignItems="center" marginBottom="l">
                <Shimmer height={28} width={100} style={{ marginRight: 12 }} />
                <Shimmer height={24} width={70} borderRadius={8} />
              </Box>

              {/* Fabric, Fit, Gender, Color cards skeleton */}
              <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="l">
                {[1, 2, 3, 4].map((i) => (
                  <Box key={i} backgroundColor="card" p="m" borderRadius="m" flexBasis="48%">
                    <Shimmer height={12} width={40} style={{ marginBottom: 6 }} />
                    <Shimmer height={16} width={60} />
                  </Box>
                ))}
              </Box>

              {/* Description skeleton */}
              <Box backgroundColor="card" p="m" borderRadius="m" marginBottom="l">
                <Shimmer height={16} width={80} style={{ marginBottom: 8 }} />
                <Shimmer height={14} width="100%" style={{ marginBottom: 4 }} />
                <Shimmer height={14} width="90%" style={{ marginBottom: 4 }} />
                <Shimmer height={14} width="75%" />
              </Box>

              {/* View on Seller's Site button skeleton */}
              <Shimmer height={48} borderRadius={8} />
            </Box>

            {/* Comments header skeleton */}
            <Box paddingHorizontal="l" marginBottom="m">
              <Shimmer height={22} width={100} />
            </Box>

            {/* Comment input skeleton */}
            <Box paddingHorizontal="l" paddingBottom="l">
              <Box flexDirection="row" alignItems="flex-end" gap="s">
                <Shimmer height={48} style={{ flex: 1 }} borderRadius={8} />
                <Shimmer width={48} height={48} borderRadius={8} />
              </Box>
            </Box>

            {/* Comment items skeleton */}
            <Box paddingHorizontal="l" paddingBottom="xl">
              {[1, 2].map((i) => (
                <Box key={i} marginBottom="m">
                  <Box flexDirection="row" alignItems="center" marginBottom="xs">
                    <Shimmer height={32} width={32} borderRadius={16} style={{ marginRight: 8 }} />
                    <Box>
                      <Shimmer height={14} width={80} />
                    </Box>
                  </Box>
                  <Box marginLeft="xl">
                    <Shimmer height={14} width="80%" style={{ marginBottom: 4 }} />
                    <Shimmer height={14} width="60%" />
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        </Box>
      </ScrollView>
    </Box>
  );
}
