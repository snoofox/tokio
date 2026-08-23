import React, { useState, useRef, useEffect, useCallback, memo } from "react";
import {
  TouchableOpacity,
  Share,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  TextInput,
} from "react-native";
import { useLayout } from "@/hooks/use-layout";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams, router, Link } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useIsFocused } from "@react-navigation/native";
import { useTheme } from "@shopify/restyle";
import {
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetTextInput,
  BottomSheetFooterProps,
  BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import { MaterialIcons } from "@expo/vector-icons";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  InfiniteData,
} from "@tanstack/react-query";
import { Image } from "expo-image";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Theme } from "@/theme";
import { APP_URL } from "@/utils/cfg";
import { Comment, Product, SearchProduct, AnyError } from "@/types/api";
import { ProductCard } from "@/components/ui/card";
import { Shimmer } from "@/components/ui/shimmer";
import { ProductCarousel } from "@/components/carousel/product-carousel";
import { DesktopContainer } from "@/components/ui/container";
import { Avatar } from "@/components/ui/avatar";
import { toast } from "@/libs/toast";
import { useAuth } from "@/ctx/auth";
import { AxiosError } from "axios";
import RenderHtml from "@/components/ui/html";
import Await from "@/components/ui/await";
import { thumbURL } from "@/utils/image";

import http from "@/libs/http";

interface CommentsResponse {
  comments: Comment[];
  page: number;
  next: boolean;
  total: number;
}

interface ProductResponse {
  product: Product;
  user_action: string | null;
}

const InputComponent = Platform.OS === "web" ? TextInput : BottomSheetTextInput;

const CommentFooter = memo(
  ({ footerProps, productId }: { footerProps: BottomSheetFooterProps; productId: string }) => {
    const [text, setText] = useState("");
    const theme = useTheme<Theme>();
    const { user } = useAuth();
    const qc = useQueryClient();
    const insets = useSafeAreaInsets();

    const { mutate: addComment, isPending: commenting } = useMutation({
      mutationFn: async (commentText: string) =>
        await http.post("/comment", { product_id: productId, text: commentText }),
      onMutate: async (commentText) => {
        const prev = qc.getQueryData([`/product/${productId}/comments`]);
        const optimistic: Comment = {
          ID: -Date.now(),
          UserID: user?.ID ?? 0,
          ProductID: productId,
          Text: commentText,
          CreatedAt: new Date().toISOString(),
          User: { ID: user?.ID ?? 0, Name: user?.Name ?? "", Avatar: user?.Avatar },
        };
        qc.setQueryData<InfiniteData<{ comments: Comment[]; total: number; next: boolean }>>(
          [`/product/${productId}/comments`],
          (old) => {
            if (!old) return old;
            const [first, ...rest] = old.pages;
            return {
              ...old,
              pages: [
                {
                  ...first,
                  comments: [optimistic, ...(first?.comments ?? [])],
                  total: (first?.total ?? 0) + 1,
                },
                ...rest,
              ],
            };
          },
        );
        setText("");
        return { prev };
      },
      onSuccess: (res) => {
        const realComment = res.data.comment;
        if (realComment) {
          qc.setQueryData<InfiniteData<{ comments: Comment[]; total: number; next: boolean }>>(
            [`/product/${productId}/comments`],
            (old) => {
              if (!old || !old.pages || old.pages.length === 0) return old;
              const [first, ...rest] = old.pages;
              let newComments = [...(first?.comments || [])];
              // Swap out the optimistic comment (which has a negative ID)
              if (newComments.length > 0 && newComments[0].ID < 0) {
                newComments[0] = realComment;
              } else {
                newComments = [realComment, ...newComments];
              }
              return {
                ...old,
                pages: [
                  {
                    ...first,
                    comments: newComments,
                    total: first.total > 0 ? first.total : 1, // Total already incremented optimistically
                  },
                  ...rest,
                ],
              };
            },
          );
        }
      },
      onError: (error, commentText, ctx) => {
        if (ctx?.prev) qc.setQueryData([`/product/${productId}/comments`], ctx.prev);
        setText((current) => (current ? current : commentText));
        const axiosErr = error as AxiosError<{ error: string }>;
        const msg = axiosErr.response?.data?.error || "Something went wrong";
        toast.error(msg);
      },
    });

    return (
      <BottomSheetFooter {...footerProps} bottomInset={insets.bottom}>
        <Box
          backgroundColor="background"
          borderTopWidth={1}
          borderColor="border"
          paddingHorizontal="l"
          paddingVertical="m"
        >
          <Box flexDirection="row" alignItems="flex-end" gap="s">
            <Box
              flex={1}
              borderRadius="m"
              borderWidth={1}
              borderColor="border"
              backgroundColor="card"
            >
              <InputComponent
                value={text}
                onChangeText={setText}
                multiline
                placeholder="Write a comment…"
                placeholderTextColor={theme.colors.mutedForeground}
                style={{
                  color: theme.colors.foreground,
                  fontSize: 14,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  minHeight: 40,
                  maxHeight: 120,
                  fontFamily: "Poppins_400Regular",
                  textAlignVertical: "top",
                }}
                onKeyPress={(e) => {
                  const event = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                  if (event.key === "Enter" && !event.shiftKey) {
                    e.preventDefault();
                    if (text.trim() && !commenting) {
                      addComment(text.trim());
                    }
                  }
                }}
              />
            </Box>
            <TouchableOpacity
              onPress={() => addComment(text.trim())}
              disabled={!text.trim() || commenting}
            >
              <Box
                width={40}
                height={40}
                borderRadius="full"
                backgroundColor={text.trim() ? "primary" : "muted"}
                alignItems="center"
                justifyContent="center"
              >
                <MaterialIcons
                  name="arrow-upward"
                  size={20}
                  color={
                    text.trim() ? theme.colors.primaryForeground : theme.colors.mutedForeground
                  }
                />
              </Box>
            </TouchableOpacity>
          </Box>
        </Box>
      </BottomSheetFooter>
    );
  },
);
CommentFooter.displayName = "CommentFooter";

export default function ProductDetails() {
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width: windowWidth, isDesktop, cols } = useLayout();
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const [showAllFlags, setShowAllFlags] = useState(false);
  const commentsSheetRef = useRef<BottomSheetModal>(null);
  const insets = useSafeAreaInsets();
  const theme = useTheme<Theme>();
  const isFocused = useIsFocused();
  const desktopMaxWidth = 1200;
  const desktopInnerWidth =
    Math.min(windowWidth, desktopMaxWidth) - theme.spacing.s * 2 - theme.spacing.xl;
  const desktopImageWidth =
    desktopInnerWidth * (500 / (desktopMaxWidth - theme.spacing.s * 2 - theme.spacing.xl));
  const desktopImageHeight = desktopImageWidth * 1.3;

  const qc = useQueryClient();

  useEffect(() => {
    if (isFocused && id) {
      http.post("/event", { product_id: id, action: "view" }).catch(() => {});
    }
  }, [isFocused, id]);

  const query = useQuery<ProductResponse, AnyError>({
    queryKey: [`/product/${id}`],
  });

  const similarQuery = useInfiniteQuery<{ products: SearchProduct[]; next: boolean }, AnyError>({
    queryKey: [`/product/${id}/similar`],
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.next ? allPages.length + 1 : undefined;
    },
  });

  const {
    data: commentPages,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isRefetching: isRefetchingComments,
    refetch: refetchComments,
    isError: isCommentsError,
    error: commentsError,
  } = useInfiniteQuery<CommentsResponse, AnyError>({
    queryKey: [`/product/${id}/comments`],
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.next ? allPages.length + 1 : undefined;
    },
  });

  const {
    mutate: deleteComment,
    isPending: deletingComment,
    variables: deletingId,
  } = useMutation({
    mutationFn: async (commentId: number) => await http.delete(`/comment/${commentId}`),
    onMutate: async (commentId) => {
      const prev = qc.getQueryData([`/product/${id}/comments`]);
      qc.setQueryData<InfiniteData<{ comments: Comment[]; total: number; next: boolean }>>(
        [`/product/${id}/comments`],
        (old) => {
          if (!old || !old.pages) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              comments: page.comments.filter((c) => c.ID !== commentId),
              total: Math.max(0, (page.total || 1) - 1),
            })),
          };
        },
      );
      return { prev };
    },
    onError: (error, _, context) => {
      if (context?.prev) qc.setQueryData([`/product/${id}/comments`], context.prev);
      const axiosErr = error as AxiosError<{ error: string }>;
      const msg = axiosErr.response?.data?.error || "Something went wrong";
      toast.error(msg);
    },
    onSettled: () => {
      refetchComments();
    },
  });

  const { mutate: reportComment } = useMutation({
    mutationFn: async (commentId: number) => await http.post(`/comment/${commentId}/report`),
    onMutate: async (commentId) => {
      qc.setQueryData<InfiniteData<{ comments: Comment[]; total: number; next: boolean }>>(
        [`/product/${id}/comments`],
        (old) => {
          if (!old || !old.pages) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              comments: page.comments.filter((c) => c.ID !== commentId),
              total: Math.max(0, (page.total || 1) - 1),
            })),
          };
        },
      );
    },
    onError: (error) => {
      const axiosErr = error as AxiosError<{ error: string }>;
      const msg = axiosErr.response?.data?.error || "Something went wrong";
      toast.error(msg);
      refetchComments();
    },
  });

  const { mutate: mutateAction } = useMutation({
    mutationFn: (action: "like" | "dislike" | "unlike" | "undislike") =>
      http.post("/event", { product_id: id, action }),
    onMutate: (action) => {
      const prev = qc.getQueryData<ProductResponse>([`/product/${id}`]);
      qc.setQueryData<ProductResponse>([`/product/${id}`], (old) => {
        if (!old) return old;
        const next = action === "unlike" || action === "undislike" ? null : action;
        return { ...old, user_action: next };
      });
      return { prev };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/likes"] });
    },
    onError: (error, _, ctx) => {
      if (ctx?.prev) qc.setQueryData([`/product/${id}`], ctx.prev);
      const axiosErr = error as AxiosError<{ error: string }>;
      toast.error(axiosErr.response?.data?.error || "Something went wrong");
    },
  });

  const renderFooter = useCallback(
    (props: BottomSheetFooterProps) => <CommentFooter footerProps={props} productId={id} />,
    [id],
  );

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.5} />
    ),
    [],
  );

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
          <DesktopContainer maxWidth={isDesktop ? desktopMaxWidth : 800}>
            <Await state={query} fallback={<Skeleton />} showBack>
              {(data) => {
                const product = data.product;
                const action = data.user_action;

                const renderSocialActions = () => (
                  <Box
                    paddingHorizontal={isDesktop ? "none" : "l"}
                    paddingVertical={isDesktop ? "none" : "none"}
                    marginBottom={isDesktop ? "l" : "none"}
                    testID="action-buttons"
                  >
                    <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                      <Box flexDirection="row" gap="s">
                        <TouchableOpacity
                          onPress={() => mutateAction(action === "like" ? "unlike" : "like")}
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
                            <MaterialIcons
                              name={action === "like" ? "favorite" : "favorite-border"}
                              size={22}
                              color={
                                action === "like" ? theme.colors.primary : theme.colors.foreground
                              }
                            />
                          </Box>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() =>
                            mutateAction(action === "dislike" ? "undislike" : "dislike")
                          }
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
                            <MaterialIcons
                              name={action === "dislike" ? "thumb-down" : "thumb-down-off-alt"}
                              size={22}
                              color={
                                action === "dislike"
                                  ? theme.colors.primary
                                  : theme.colors.foreground
                              }
                            />
                          </Box>
                        </TouchableOpacity>

                        <TouchableOpacity onPress={() => commentsSheetRef.current?.present()}>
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
                            <MaterialIcons
                              name="chat-bubble-outline"
                              size={22}
                              color={theme.colors.foreground}
                            />
                            {commentPages?.pages?.[0]?.total ? (
                              <Box
                                position="absolute"
                                top={-4}
                                right={-4}
                                backgroundColor="destructive"
                                borderRadius="full"
                                minWidth={20}
                                height={20}
                                justifyContent="center"
                                alignItems="center"
                                paddingHorizontal="xs"
                              >
                                <Text
                                  variant="captionExtraBold"
                                  color="destructiveForeground"
                                  fontSize={10}
                                >
                                  {commentPages.pages[0].total > 99
                                    ? "99+"
                                    : commentPages.pages[0].total}
                                </Text>
                              </Box>
                            ) : null}
                          </Box>
                        </TouchableOpacity>
                      </Box>

                      <TouchableOpacity
                        onPress={async () => {
                          const url = `${APP_URL}/product/${product.ID}`;
                          const content = {
                            message: `Check out this ${product.Category} from ${product.Brand || "tokio"}: ${product.Title}`,
                            url: url,
                            title: product.Title,
                          };

                          if (Platform.OS === "ios" || Platform.OS === "android") {
                            await Share.share({
                              message: `${content.message}\n\n${url}`,
                              url: url,
                              title: content.title,
                            });
                          } else {
                            if (navigator.share) {
                              await navigator.share(content);
                            } else {
                              await navigator.clipboard.writeText(`${content.message}\n\n${url}`);
                            }
                          }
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

                const renderBigActions = () => (
                  <Box
                    paddingHorizontal={isDesktop ? "none" : "l"}
                    marginBottom="l"
                    marginTop={isDesktop ? "m" : "none"}
                  >
                    <Box flexDirection="row" gap="m">
                      <Link
                        href={{
                          pathname: "/(tabs)/spotlight",
                          params: {
                            from: "product",
                            sharedProduct: JSON.stringify({
                              id: product.ID,
                              title: product.Title,
                              image: product.Images?.[0],
                            }),
                          },
                        }}
                        asChild
                      >
                        <TouchableOpacity style={{ flex: 1 }} activeOpacity={0.8}>
                          <Box
                            paddingVertical="m"
                            paddingHorizontal="m"
                            borderRadius="m"
                            style={{ backgroundColor: theme.colors.primary + "1A" }}
                            alignItems="center"
                            justifyContent="center"
                          >
                            <Box
                              flexDirection="row"
                              alignItems="center"
                              justifyContent="center"
                              gap="s"
                            >
                              <MaterialIcons
                                name="auto-awesome"
                                size={18}
                                color={theme.colors.primary}
                              />
                              <Text
                                variant="buttonLabel"
                                color="primary"
                                fontSize={13}
                                letterSpacing={0.5}
                              >
                                Ask AI
                              </Text>
                            </Box>
                          </Box>
                        </TouchableOpacity>
                      </Link>

                      <Link
                        href={{
                          pathname: "/product/[id]/try-on",
                          params: {
                            id: product.ID,
                            productId: product.ID,
                            productImage: product.Images?.[0],
                            productTitle: product.Title,
                            fit: product.Fit,
                            fabric: product.Fabric,
                          },
                        }}
                        asChild
                      >
                        <TouchableOpacity style={{ flex: 1 }} activeOpacity={0.8}>
                          <Box
                            paddingVertical="m"
                            paddingHorizontal="m"
                            borderRadius="m"
                            style={{ backgroundColor: theme.colors.secondary + "1A" }}
                            alignItems="center"
                            justifyContent="center"
                          >
                            <Box
                              flexDirection="row"
                              alignItems="center"
                              justifyContent="center"
                              gap="s"
                            >
                              <MaterialIcons
                                name="auto-fix-high"
                                size={18}
                                color={theme.colors.secondary}
                              />
                              <Text
                                variant="buttonLabel"
                                color="secondary"
                                fontSize={13}
                                letterSpacing={0.5}
                              >
                                Try On
                              </Text>
                            </Box>
                          </Box>
                        </TouchableOpacity>
                      </Link>
                    </Box>
                  </Box>
                );

                const renderStoreAndBuy = () => (
                  <Box>
                    {product.Store && (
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
                          marginBottom={product.Store.Flags?.length ? "s" : "none"}
                        >
                          {product.Store.Logo ? (
                            <Image
                              source={{ uri: product.Store.Logo }}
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
                              <MaterialIcons
                                name="store"
                                size={20}
                                color={theme.colors.secondaryForeground}
                              />
                            </Box>
                          )}
                          <Box flex={1}>
                            <Text selectable variant="bodyBold" fontSize={15}>
                              {product.Store.Name || product.Store.Domain}
                            </Text>
                            {product.Store.Name && (
                              <Text
                                selectable
                                variant="caption"
                                color="mutedForeground"
                                fontSize={12}
                              >
                                {product.Store.Domain}
                              </Text>
                            )}
                          </Box>
                        </Box>
                        {(() => {
                          const flags = (product.Store.Flags ?? [])
                            .map((flag) => {
                              const flagText = typeof flag === "string" ? flag : flag?.text || "";
                              const flagColor =
                                typeof flag === "string" ? "" : (flag?.color || "").toLowerCase();
                              return { flagText, flagColor };
                            })
                            .filter((f) => f.flagText)
                            .sort((a, b) => {
                              const rank = (c: string) =>
                                c === "red" || c === "destructive"
                                  ? 0
                                  : c === "yellow" || c === "warning"
                                    ? 1
                                    : c === "blue" || c === "info"
                                      ? 2
                                      : c === "green" || c === "success"
                                        ? 3
                                        : 4;
                              return rank(a.flagColor) - rank(b.flagColor);
                            });

                          if (flags.length === 0) return null;

                          const shown = showAllFlags ? flags : flags.slice(0, 2);
                          const extra = flags.length - shown.length;

                          const iconFor = (
                            flagColor: string,
                          ): React.ComponentProps<typeof MaterialIcons>["name"] => {
                            if (flagColor === "red" || flagColor === "destructive")
                              return "warning";
                            if (flagColor === "green" || flagColor === "success") return "verified";
                            if (flagColor === "yellow" || flagColor === "warning")
                              return "warning-amber";
                            if (flagColor === "blue" || flagColor === "info") return "info";
                            return "info-outline";
                          };

                          const colorFor = (flagColor: string): string => {
                            if (flagColor === "red" || flagColor === "destructive")
                              return theme.colors.destructive;
                            if (flagColor === "green" || flagColor === "success")
                              return theme.colors.green;
                            if (flagColor === "yellow" || flagColor === "warning")
                              return theme.colors.yellow;
                            if (flagColor === "blue" || flagColor === "info")
                              return theme.colors.blue;
                            return theme.colors.mutedForeground;
                          };

                          return (
                            <Box flexDirection="row" flexWrap="wrap" gap="m">
                              {shown.map((f, idx) => (
                                <Box
                                  key={`${f.flagText}-${idx}`}
                                  flexDirection="row"
                                  alignItems="center"
                                  gap="xs"
                                >
                                  <MaterialIcons
                                    name={iconFor(f.flagColor)}
                                    size={13}
                                    color={colorFor(f.flagColor)}
                                  />
                                  <Text
                                    variant="caption"
                                    fontSize={11}
                                    fontWeight="500"
                                    color="mutedForeground"
                                  >
                                    {f.flagText}
                                  </Text>
                                </Box>
                              ))}
                              {extra > 0 && (
                                <TouchableOpacity onPress={() => setShowAllFlags(true)} hitSlop={6}>
                                  <Text
                                    variant="caption"
                                    fontSize={11}
                                    fontWeight="600"
                                    color="primary"
                                    style={{ alignSelf: "center" }}
                                  >
                                    +{extra} more
                                  </Text>
                                </TouchableOpacity>
                              )}
                              {showAllFlags && flags.length > 2 && (
                                <TouchableOpacity
                                  onPress={() => setShowAllFlags(false)}
                                  hitSlop={6}
                                >
                                  <Text
                                    variant="caption"
                                    fontSize={11}
                                    fontWeight="600"
                                    color="primary"
                                    style={{ alignSelf: "center" }}
                                  >
                                    Less
                                  </Text>
                                </TouchableOpacity>
                              )}
                            </Box>
                          );
                        })()}
                      </Box>
                    )}

                    {product.URL && (
                      <Box marginBottom="xl">
                        <TouchableOpacity onPress={() => WebBrowser.openBrowserAsync(product.URL)}>
                          <Box
                            flexDirection="row"
                            alignItems="center"
                            justifyContent="center"
                            padding="m"
                            backgroundColor="muted"
                            borderRadius="m"
                          >
                            <MaterialIcons
                              name="shopping-bag"
                              size={18}
                              color={theme.colors.primary}
                            />
                            <Text
                              variant="buttonLabel"
                              color="primary"
                              marginLeft="s"
                              fontSize={14}
                              letterSpacing={0.5}
                            >
                              Shop Now
                            </Text>
                          </Box>
                        </TouchableOpacity>
                      </Box>
                    )}
                  </Box>
                );

                return (
                  <>
                    {!isDesktop && (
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
                            style={Platform.select({
                              web: { boxShadow: "0px 2px 4px rgba(0,0,0,0.1)" },
                              default: {
                                shadowColor: "#000",
                                shadowOffset: { width: 0, height: 2 },
                                shadowOpacity: 0.1,
                                shadowRadius: 4,
                                elevation: 2,
                              },
                            })}
                          >
                            <MaterialIcons
                              name="arrow-back"
                              size={24}
                              color={theme.colors.foreground}
                            />
                          </Box>
                        </TouchableOpacity>
                      </Box>
                    )}
                    <FlashList
                      data={similarQuery.data?.pages?.flatMap((p) => p.products) ?? []}
                      numColumns={cols}
                      keyExtractor={(item) => item.ID.toString()}
                      keyboardDismissMode="on-drag"
                      refreshControl={
                        <RefreshControl
                          refreshing={query.isRefetching || similarQuery.isRefetching}
                          onRefresh={async () =>
                            await Promise.all([query.refetch(), similarQuery.refetch()])
                          }
                          tintColor={theme.colors.primary}
                        />
                      }
                      onEndReached={() => {
                        if (
                          isFocused &&
                          similarQuery.hasNextPage &&
                          !similarQuery.isFetchingNextPage
                        ) {
                          similarQuery.fetchNextPage();
                        }
                      }}
                      renderItem={({ item }) => (
                        <Box padding="s" flex={1}>
                          <Link
                            href={{
                              pathname: `/product/[id]`,
                              params: { id: item.ID.toString() },
                            }}
                            asChild
                          >
                            <ProductCard
                              id={item.ID.toString()}
                              image={item.Image}
                              title={item.Title}
                              price={item.Price}
                              currency={item.Currency}
                              brand={item.StoreName || item.Brand || item.StoreDomain}
                            />
                          </Link>
                        </Box>
                      )}
                      ListHeaderComponent={
                        <Box alignItems="center" width="100%">
                          <Box
                            flexDirection={isDesktop ? "row" : "column"}
                            alignItems={isDesktop ? "stretch" : "center"}
                            width="100%"
                            paddingHorizontal={isDesktop ? "s" : "none"}
                            paddingTop={isDesktop ? "xl" : "none"}
                            gap={isDesktop ? "xl" : "none"}
                          >
                            <Box width={isDesktop ? desktopImageWidth : "100%"}>
                              <ProductCarousel
                                images={product?.Images}
                                width={isDesktop ? desktopImageWidth : windowWidth}
                                height={isDesktop ? desktopImageHeight : windowWidth * 1.35}
                                isDesktop={isDesktop}
                              />
                              {isDesktop && <Box marginTop="m">{renderSocialActions()}</Box>}
                            </Box>
                            <Box flex={1} minWidth={0} width={isDesktop ? undefined : "100%"}>
                              <Box
                                width="100%"
                                flex={isDesktop ? 1 : undefined}
                                justifyContent={isDesktop ? "space-between" : "flex-start"}
                              >
                                {!isDesktop && (
                                  <Box paddingVertical="l">
                                    {renderBigActions()}
                                    {renderSocialActions()}
                                  </Box>
                                )}

                                {/* PRODUCT */}
                                <Box
                                  paddingHorizontal={isDesktop ? "none" : "l"}
                                  flex={isDesktop ? 1 : undefined}
                                >
                                  <Box marginBottom="l">
                                    <Box
                                      flexDirection="row"
                                      alignItems="center"
                                      justifyContent="space-between"
                                      marginBottom="xs"
                                    >
                                      {product.Store?.Name ||
                                      product.Brand ||
                                      product.Store?.Domain ? (
                                        <Text
                                          variant="captionBold"
                                          color="primary"
                                          textTransform="uppercase"
                                          letterSpacing={1.5}
                                          fontSize={12}
                                        >
                                          {product.Store?.Name ||
                                            product.Brand ||
                                            product.Store?.Domain}
                                        </Text>
                                      ) : (
                                        <Box />
                                      )}
                                    </Box>
                                    <Text
                                      selectable
                                      variant="subheader"
                                      fontSize={24}
                                      lineHeight={30}
                                      marginBottom="s"
                                    >
                                      {product.Title}
                                    </Text>
                                    <Link
                                      href={{
                                        pathname: "/product/[id]/history",
                                        params: {
                                          id: product.ID,
                                          title: product.Title,
                                          currentPrice: product.Price,
                                          currency: product.Currency,
                                        },
                                      }}
                                      asChild
                                    >
                                      <TouchableOpacity activeOpacity={0.75}>
                                        <Text
                                          selectable
                                          variant="header"
                                          color="primary"
                                          fontSize={30}
                                        >
                                          {`${product.Currency} ${product.Price}`}
                                        </Text>
                                        <Box
                                          flexDirection="row"
                                          alignItems="center"
                                          gap="xs"
                                          marginTop="xs"
                                          alignSelf="flex-start"
                                          paddingHorizontal="s"
                                          paddingVertical="xs"
                                          borderRadius="s"
                                          style={{ backgroundColor: theme.colors.primary + "18" }}
                                        >
                                          <MaterialIcons
                                            name="trending-down"
                                            size={13}
                                            color={theme.colors.primary}
                                          />
                                          <Text
                                            variant="caption"
                                            color="primary"
                                            fontSize={11}
                                            fontWeight="600"
                                            letterSpacing={0.3}
                                          >
                                            Track Price
                                          </Text>
                                        </Box>
                                      </TouchableOpacity>
                                    </Link>
                                  </Box>

                                  <Box marginBottom="l">
                                    <Box
                                      overflow="hidden"
                                      style={{
                                        maxHeight: isDescExpanded
                                          ? undefined
                                          : isDesktop
                                            ? 320
                                            : 160,
                                      }}
                                    >
                                      {product.Desc && (
                                        <Box marginBottom="l">
                                          <Text
                                            variant="bodyBold"
                                            marginBottom="s"
                                            fontSize={16}
                                            textTransform="uppercase"
                                            letterSpacing={0.5}
                                          >
                                            Description
                                          </Text>
                                          <Box paddingTop="s">
                                            <RenderHtml html={product.Desc} />
                                          </Box>
                                        </Box>
                                      )}

                                      <Box
                                        borderRadius="m"
                                        borderWidth={1}
                                        borderColor="border"
                                        marginBottom="l"
                                        overflow="hidden"
                                      >
                                        {[
                                          {
                                            label: "Fabric",
                                            val: product.Fabric,
                                          },
                                          {
                                            label: "Fit",
                                            val: product.Fit,
                                          },
                                          {
                                            label: "Gender",
                                            val: product.Gender,
                                          },
                                          {
                                            label: "Color",
                                            val: product.Color,
                                          },
                                        ]
                                          .filter((i) => {
                                            if (!i.val) return false;
                                            if (
                                              i.label === "Color" &&
                                              i.val.toLowerCase() === "default"
                                            )
                                              return false;
                                            if (
                                              i.label === "Gender" &&
                                              i.val.toLowerCase() === "other"
                                            )
                                              return false;
                                            return true;
                                          })
                                          .map((item, index, arr) => (
                                            <Box
                                              key={item.label}
                                              flexDirection="row"
                                              borderBottomWidth={index < arr.length - 1 ? 1 : 0}
                                              borderColor="border"
                                            >
                                              <Box
                                                flex={1}
                                                padding="m"
                                                borderRightWidth={1}
                                                borderColor="border"
                                                justifyContent="center"
                                              >
                                                <Text
                                                  variant="captionSemiBold"
                                                  color="mutedForeground"
                                                >
                                                  {item.label}
                                                </Text>
                                              </Box>
                                              <Box flex={2} padding="m" justifyContent="center">
                                                <Text
                                                  variant="bodySemiBold"
                                                  textTransform="capitalize"
                                                >
                                                  {item.val?.toLowerCase()}
                                                </Text>
                                              </Box>
                                            </Box>
                                          ))}
                                      </Box>
                                    </Box>

                                    {!isDescExpanded && (
                                      <Box
                                        position="absolute"
                                        bottom={24}
                                        left={0}
                                        right={0}
                                        height={60}
                                        style={{
                                          backgroundColor: theme.colors.background,
                                          opacity: 0.8,
                                        }}
                                        pointerEvents="none"
                                      />
                                    )}

                                    <TouchableOpacity
                                      onPress={() => setIsDescExpanded(!isDescExpanded)}
                                    >
                                      <Text variant="bodySemiBold" color="primary" marginTop="s">
                                        {isDescExpanded ? "Read Less" : "Read More"}
                                      </Text>
                                    </TouchableOpacity>
                                  </Box>

                                  {isDesktop && renderBigActions()}
                                  {renderStoreAndBuy()}
                                </Box>
                              </Box>
                            </Box>
                          </Box>

                          {/* Similar Posts Header */}
                          <Box
                            paddingHorizontal="l"
                            paddingVertical="m"
                            marginBottom="s"
                            width="100%"
                          >
                            <Text variant="subheader" fontSize={20}>
                              More Like This
                            </Text>
                          </Box>
                        </Box>
                      }
                      ListEmptyComponent={
                        !similarQuery.isPending ? (
                          <Box padding="l" alignItems="center">
                            <Text variant="body" color="mutedForeground">
                              No similar products found.
                            </Text>
                          </Box>
                        ) : (
                          <Box flexDirection="row" flexWrap="wrap" paddingHorizontal="xs">
                            {Array.from({ length: 10 }).map((_, i) => (
                              <Box key={i} width={`${100 / cols}%`} padding="s">
                                <Box padding="none" overflow="hidden" backgroundColor="transparent">
                                  <Box
                                    width="100%"
                                    style={{ aspectRatio: 0.75 }}
                                    backgroundColor="muted"
                                  >
                                    <Shimmer width="100%" height="100%" borderRadius={0} />
                                  </Box>
                                  <Box paddingVertical="s" paddingHorizontal="xs">
                                    <Shimmer height={12} width="40%" style={{ marginBottom: 8 }} />
                                    <Shimmer height={14} width="80%" style={{ marginBottom: 8 }} />
                                    <Shimmer height={14} width="30%" />
                                  </Box>
                                </Box>
                              </Box>
                            ))}
                          </Box>
                        )
                      }
                      ListFooterComponent={
                        similarQuery.isFetchingNextPage ? (
                          <Box flexDirection="row" flexWrap="wrap" paddingHorizontal="xs">
                            {Array.from({ length: 10 }).map((_, i) => (
                              <Box key={i} width={`${100 / cols}%`} padding="s">
                                <Box padding="none" overflow="hidden" backgroundColor="transparent">
                                  <Box
                                    width="100%"
                                    style={{ aspectRatio: 0.75 }}
                                    backgroundColor="muted"
                                  >
                                    <Shimmer width="100%" height="100%" borderRadius={0} />
                                  </Box>
                                  <Box paddingVertical="s" paddingHorizontal="xs">
                                    <Shimmer height={12} width="40%" style={{ marginBottom: 8 }} />
                                    <Shimmer height={14} width="80%" style={{ marginBottom: 8 }} />
                                    <Shimmer height={14} width="30%" />
                                  </Box>
                                </Box>
                              </Box>
                            ))}
                          </Box>
                        ) : null
                      }
                    />

                    {/* Comments Bottom Sheet */}
                    <BottomSheetModal
                      ref={commentsSheetRef}
                      index={0}
                      snapPoints={["70%", "90%"]}
                      enablePanDownToClose
                      backdropComponent={renderBackdrop}
                      backgroundStyle={{ backgroundColor: theme.colors.background }}
                      handleIndicatorStyle={{ backgroundColor: theme.colors.muted }}
                      keyboardBehavior="extend"
                      footerComponent={renderFooter}
                      detached={isDesktop}
                      bottomInset={isDesktop ? 60 : 0}
                      style={
                        isDesktop
                          ? {
                              marginHorizontal: Math.max(0, (windowWidth - 600) / 2),
                            }
                          : undefined
                      }
                    >
                      <BottomSheetScrollView contentContainerStyle={{ paddingBottom: 100 }}>
                        <Box
                          paddingHorizontal="l"
                          paddingVertical="m"
                          borderBottomWidth={1}
                          borderColor="border"
                          flexDirection="row"
                          justifyContent="space-between"
                          alignItems="center"
                        >
                          <Text variant="subheader" fontSize={20}>
                            Comments ({commentPages?.pages?.[0]?.total ?? 0})
                          </Text>
                        </Box>
                        {isCommentsError ? (
                          <Box padding="xl" alignItems="center" gap="s">
                            <MaterialIcons
                              name="error-outline"
                              size={48}
                              color={theme.colors.destructive}
                            />
                            <Text
                              variant="body"
                              color="destructive"
                              marginTop="s"
                              textAlign="center"
                            >
                              {commentsError?.type === "server"
                                ? commentsError.message
                                : commentsError?.type === "network"
                                  ? "No internet connection."
                                  : "Couldn't load comments. Pull down to retry."}
                            </Text>
                            <Button
                              label="Retry"
                              variant="outline"
                              onPress={() => refetchComments()}
                              isLoading={isRefetchingComments}
                            />
                          </Box>
                        ) : commentPages?.pages?.[0]?.comments?.length ? (
                          commentPages.pages
                            .flatMap((p) => p.comments)
                            .map((item) => (
                              <Box
                                key={item.ID.toString()}
                                paddingHorizontal="l"
                                paddingVertical="m"
                                flexDirection="row"
                                gap="m"
                                style={{
                                  opacity: deletingComment && deletingId === item.ID ? 0.4 : 1,
                                }}
                              >
                                <Box
                                  style={[styles.avatar, { backgroundColor: theme.colors.muted }]}
                                  overflow="hidden"
                                >
                                  {item.User.Avatar ? (
                                    <Image
                                      source={{ uri: thumbURL(item.User.Avatar) }}
                                      style={{ width: "100%", height: "100%" }}
                                      contentFit="cover"
                                    />
                                  ) : (
                                    <Avatar name={item.User.Name} size={36} />
                                  )}
                                </Box>
                                <Box flex={1}>
                                  <Box
                                    flexDirection="row"
                                    justifyContent="space-between"
                                    alignItems="center"
                                  >
                                    <Box flexDirection="row" alignItems="center" gap="s">
                                      <Text variant="bodyBold" fontSize={13}>
                                        {item.User.Name}
                                      </Text>
                                      {item.User.ID === user?.ID && (
                                        <View
                                          style={[
                                            styles.ownBadge,
                                            { backgroundColor: theme.colors.accent },
                                          ]}
                                        >
                                          <Text
                                            variant="captionExtraBold"
                                            fontSize={9}
                                            color="primary"
                                          >
                                            YOU
                                          </Text>
                                        </View>
                                      )}
                                    </Box>
                                    <Box flexDirection="row" alignItems="center" gap="s">
                                      <Text variant="caption" fontSize={11} color="mutedForeground">
                                        {new Date(item.CreatedAt).toLocaleDateString(undefined, {
                                          month: "short",
                                          day: "numeric",
                                        })}
                                      </Text>
                                      {item.User.ID === user?.ID && (
                                        <TouchableOpacity
                                          onPress={() => deleteComment(item.ID)}
                                          hitSlop={10}
                                        >
                                          <MaterialIcons
                                            name="delete-outline"
                                            size={16}
                                            color={theme.colors.mutedForeground}
                                          />
                                        </TouchableOpacity>
                                      )}
                                      {item.User.ID !== user?.ID && (
                                        <TouchableOpacity
                                          onPress={() => reportComment(item.ID)}
                                          hitSlop={10}
                                        >
                                          <MaterialIcons
                                            name="flag"
                                            size={16}
                                            color={theme.colors.mutedForeground}
                                          />
                                        </TouchableOpacity>
                                      )}
                                    </Box>
                                  </Box>
                                  <Text
                                    selectable
                                    variant="body"
                                    fontSize={14}
                                    color="foreground"
                                    lineHeight={22}
                                    marginTop="xs"
                                  >
                                    {item.Text}
                                  </Text>
                                </Box>
                              </Box>
                            ))
                        ) : (
                          <Box padding="xl" alignItems="center">
                            <Text color="mutedForeground">No comments yet. Be the first!</Text>
                          </Box>
                        )}
                        {hasNextPage && (
                          <Box padding="m" alignItems="center">
                            <Button
                              label="Load More"
                              variant="ghost"
                              isLoading={isFetchingNextPage}
                              onPress={() => fetchNextPage()}
                            />
                          </Box>
                        )}
                      </BottomSheetScrollView>
                    </BottomSheetModal>
                  </>
                );
              }}
            </Await>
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
  const theme = useTheme<Theme>();
  const desktopMaxWidth = 1200;
  const desktopInnerWidth = Math.min(w, desktopMaxWidth) - theme.spacing.s * 2 - theme.spacing.xl;
  const desktopImageWidth =
    desktopInnerWidth * (500 / (desktopMaxWidth - theme.spacing.s * 2 - theme.spacing.xl));
  const desktopImageHeight = desktopImageWidth * 1.3;

  const carouselWidth = isDesktop ? desktopImageWidth : w;
  const carouselHeight = isDesktop ? desktopImageHeight : w * 1.35;

  const renderSocialActionSkeleton = () => (
    <Box
      flexDirection="row"
      justifyContent="space-between"
      alignItems="center"
      paddingHorizontal={isDesktop ? "none" : "l"}
      paddingVertical={isDesktop ? "none" : "none"}
      marginBottom={isDesktop ? "l" : "none"}
    >
      <Box flexDirection="row" gap="s">
        {[1, 2, 3, 4].map((i) => (
          <Shimmer key={i} width={48} height={48} borderRadius={24} />
        ))}
      </Box>
      <Shimmer width={48} height={48} borderRadius={24} />
    </Box>
  );

  const renderBigActionSkeleton = () => (
    <Box
      paddingHorizontal={isDesktop ? "none" : "l"}
      marginBottom="l"
      marginTop={isDesktop ? "m" : "none"}
    >
      <Box flexDirection="row" gap="m">
        <Shimmer width="48%" height={48} borderRadius={8} />
        <Shimmer width="48%" height={48} borderRadius={8} />
      </Box>
    </Box>
  );

  const renderStoreAndBuySkeleton = () => (
    <Box>
      <Shimmer height={48} borderRadius={8} />
    </Box>
  );

  return (
    <Box flex={1} backgroundColor="background" testID="product-skeleton">
      <ScrollView showsVerticalScrollIndicator={false}>
        <Box alignItems="center" width="100%">
          <Box
            flexDirection={isDesktop ? "row" : "column"}
            alignItems={isDesktop ? "stretch" : "center"}
            width="100%"
            paddingHorizontal={isDesktop ? "s" : "none"}
            paddingTop={isDesktop ? "xl" : "none"}
            gap={isDesktop ? "xl" : "none"}
          >
            <Box width={isDesktop ? desktopImageWidth : "100%"}>
              {/* Image carousel skeleton */}
              <Box
                height={carouselHeight}
                width={carouselWidth}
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
              {isDesktop && <Box marginTop="m">{renderSocialActionSkeleton()}</Box>}
            </Box>
            <Box flex={1} width={isDesktop ? undefined : "100%"}>
              <Box
                width="100%"
                flex={isDesktop ? 1 : undefined}
                justifyContent={isDesktop ? "space-between" : "flex-start"}
              >
                {!isDesktop && (
                  <Box paddingVertical="l">
                    {renderBigActionSkeleton()}
                    {renderSocialActionSkeleton()}
                  </Box>
                )}

                {/* Product info skeleton */}
                <Box
                  paddingHorizontal={isDesktop ? "none" : "l"}
                  paddingVertical={isDesktop ? "none" : "l"}
                  flex={isDesktop ? 1 : undefined}
                >
                  {/* Brand skeleton */}
                  <Shimmer height={14} width={80} style={{ marginBottom: 8 }} />

                  {/* Title skeleton */}
                  <Shimmer height={24} width="90%" style={{ marginBottom: 12 }} />

                  {/* Price and category skeleton */}
                  <Box flexDirection="row" alignItems="center" marginBottom="xl">
                    <Shimmer height={28} width={100} style={{ marginRight: 12 }} />
                    <Shimmer height={24} width={70} borderRadius={8} />
                  </Box>

                  {/* Attributes table skeleton */}
                  <Box
                    borderWidth={1}
                    borderColor="border"
                    borderRadius="l"
                    marginBottom="l"
                    overflow="hidden"
                  >
                    {[1, 2, 3, 4].map((i) => (
                      <Box
                        key={i}
                        flexDirection="row"
                        borderBottomWidth={i < 4 ? 1 : 0}
                        borderColor="border"
                      >
                        <Box flex={1} padding="m" borderRightWidth={1} borderColor="border">
                          <Shimmer height={14} width={60} />
                        </Box>
                        <Box flex={2} padding="m">
                          <Shimmer height={16} width={100} />
                        </Box>
                      </Box>
                    ))}
                  </Box>

                  {/* Description skeleton */}
                  <Box marginBottom="xl">
                    <Shimmer height={18} width={120} style={{ marginBottom: 12 }} />
                    <Shimmer height={14} width="100%" style={{ marginBottom: 6 }} />
                    <Shimmer height={14} width="95%" style={{ marginBottom: 6 }} />
                    <Shimmer height={14} width="85%" style={{ marginBottom: 6 }} />
                    <Shimmer height={14} width="60%" />
                  </Box>
                </Box>

                {isDesktop && renderBigActionSkeleton()}
                {renderStoreAndBuySkeleton()}
              </Box>
            </Box>
          </Box>
        </Box>
      </ScrollView>
    </Box>
  );
}
