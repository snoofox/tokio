import React, { useState, useCallback, memo, useMemo } from "react";
import {
  TouchableOpacity,
  useWindowDimensions,
  Share,
  Platform,
  Linking,
  RefreshControl,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams, router } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { useQuery, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import http from "@/utils/http";
import { APP_URL } from "@/utils/cfg";
import { ProductDetailsResponse, ReviewsResponse, Review, Product } from "@/types/api";
import ProductSkeleton from "@/components/skeletons/product-skeleton";
import RenderHtml from "@/components/render-html";
import { ErrorHandler } from "@/components/errors";
import { ProductCarousel } from "@/components/carousel/product-carousel";
import { DesktopContainer } from "@/components/desktop-container";
import RatingSummary from "@/components/rating-summary";
import ReviewForm from "@/components/review-form";
import ReviewItem from "@/components/review-item";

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
          <Box flexDirection="row" alignItems="center" gap="m" marginBottom={p.Store.Flags?.length ? "s" : "none"}>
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

export default function ProductDetails() {
  const theme = useTheme<Theme>();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);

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
    data: reviewPages,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch: refetchReviews,
  } = useInfiniteQuery<ReviewsResponse>({
    queryKey: [`/product/${id}/reviews`],
    queryFn: async ({ pageParam = 1 }) => {
      const res = await http.get(`/product/${id}/reviews?page=${pageParam}`);
      return res.data;
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.next ? allPages.length + 1 : undefined;
    },
    enabled: !!id,
  });

  const { data: myReview } = useQuery<{ review: Review | null }>({
    queryKey: [`/product/${id}/my-review`],
    queryFn: async () => {
      const res = await http.get(`/product/${id}/my-review`);
      return res.data;
    },
    enabled: !!id,
    retry: false,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetchProduct(), refetchReviews()]);
    setRefreshing(false);
  }, [refetchProduct, refetchReviews]);

  const handleAction = useCallback(
    async (type: "liked" | "disliked" | "saved") => {
      if (!data?.product) return;

      const previousData = queryClient.getQueryData<ProductDetailsResponse>([`/product/${id}`]);

      // Optimistically update the query data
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

  const handleReviewSubmit = useCallback(() => {
    setShowReviewForm(false);
    queryClient.invalidateQueries({ queryKey: [`/product/${id}/reviews`] });
    queryClient.invalidateQueries({ queryKey: [`/product/${id}/my-review`] });
  }, [id, queryClient]);

  const handleDeleteReview = useCallback(
    async (reviewId: number) => {
      try {
        await http.delete(`/review/${reviewId}`);
        queryClient.setQueryData([`/product/${id}/my-review`], { review: null });
        queryClient.invalidateQueries({ queryKey: [`/product/${id}/reviews`] });
      } catch (err) {
        console.error("Delete review failed:", err);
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

  if (isLoading && !data) return <ProductSkeleton />;

  const isDesktop = windowWidth > 768;
  const reviews = reviewPages?.pages?.flatMap((p) => p?.reviews ?? []) ?? [];
  const summary = reviewPages?.pages?.[0]?.summary;
  const reviewTotal = reviewPages?.pages?.[0]?.total || 0;
  const hasReviewed = !!myReview?.review;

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
              data={reviews}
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
                    <ReviewItem
                      review={item}
                      isOwn={item.ID === myReview?.review?.ID}
                      onDelete={handleDeleteReview}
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

                    {summary && summary.total > 0 && (
                      <RatingSummary
                        average={summary.average}
                        total={summary.total}
                        counts={summary.counts}
                      />
                    )}

                    <Box
                      flexDirection="row"
                      justifyContent="space-between"
                      alignItems="center"
                      paddingHorizontal="l"
                      marginBottom="m"
                    >
                      <Text variant="subheader" fontSize={20}>
                        Reviews ({reviewTotal})
                      </Text>
                      {!hasReviewed && !showReviewForm && (
                        <TouchableOpacity
                          onPress={() => {
                            setShowReviewForm(true);
                          }}
                        >
                          <Box
                            flexDirection="row"
                            alignItems="center"
                            gap="xs"
                            backgroundColor="primary"
                            px="m"
                            py="s"
                            borderRadius="m"
                          >
                            <MaterialIcons name="rate-review" size={16} color="white" />
                            <Text variant="buttonLabel" color="white" fontSize={13}>
                              Write Review
                            </Text>
                          </Box>
                        </TouchableOpacity>
                      )}
                    </Box>
                    {showReviewForm && !hasReviewed && (
                      <ReviewForm
                        productId={id}
                        onSubmit={handleReviewSubmit}
                        onCancel={() => setShowReviewForm(false)}
                      />
                    )}
                  </Box>
                </Box>
              }
              ListEmptyComponent={
                !showReviewForm && !hasReviewed ? (
                  <Box alignItems="center" paddingVertical="xl">
                    <MaterialIcons
                      name="rate-review"
                      size={48}
                      color={theme.colors.mutedForeground}
                    />
                    <Text variant="body" color="mutedForeground" marginTop="m" textAlign="center">
                      No reviews yet. Be the first to review!
                    </Text>
                  </Box>
                ) : null
              }
            />
          </DesktopContainer>
        </KeyboardAvoidingView>
      </Box>
    </SafeAreaView>
  );
}
