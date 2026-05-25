import React, { useRef, useMemo, memo, useState, useEffect, useCallback } from "react";
import {
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Keyboard,
  ScrollView,
  ActivityIndicator,
  View,
  ViewStyle,
  Platform,
} from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withRepeat,
  withTiming,
  withDelay,
  Easing,
} from "react-native-reanimated";
import { FlashList, FlashListRef } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { useLocalSearchParams, router, useNavigation } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { useAuth } from "@/ctx/auth";
import { Message, SharedProduct, ContentBlock, Product } from "@/types/chat";
import { usePaywall } from "@/ctx/paywall";
import { MSG } from "@/utils/const";
import { Shimmer } from "@/components/ui/shimmer";
import CatSvg from "@/assets/svg/undraw_cat.svg";
import { DesktopContainer } from "@/components/ui/container";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/libs/toast";
import { AxiosError } from "axios";
import EventSource, { ErrorEvent } from "react-native-sse";
import http, { getAuthHeaders } from "@/libs/http";
import { AGENT_URL } from "@/utils/cfg";
import getCurrencySymbol from "@/utils/symbol";
import Markdown from "react-native-markdown-display";
import { BottomSheetModal, BottomSheetScrollView, BottomSheetBackdrop } from "@gorhom/bottom-sheet";

import { ProductCard } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useLayout } from "@/hooks/use-layout";
import { useDisclosure } from "@/hooks/use-disclosure";

interface ArtifactProps {
  onOpen: () => void;
  products?: Product[];
  title?: string;
  subtitle?: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
}

const THUMB = 38;
const OVERLAP = 12;

function imageUri(item: Product): string | null {
  if (!item.images) return null;
  try {
    const parsed = typeof item.images === "string" ? JSON.parse(item.images) : item.images;
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    if (typeof first === "string") return first;
  } catch {
    if (typeof item.images === "string") return item.images;
  }
  return null;
}

function Artifact({
  onOpen,
  products = [],
  title = "Search Results",
  subtitle = "Tap to view products",
  icon = "auto-awesome",
}: ArtifactProps) {
  const theme = useTheme<Theme>();
  const { isDesktop } = useLayout();
  const max = isDesktop ? 5 : 4;
  const shown = products.slice(0, max);
  const overflow = products.length - shown.length;
  const stackWidth =
    shown.length > 0
      ? THUMB + (shown.length - 1) * (THUMB - OVERLAP) + (overflow > 0 ? THUMB - OVERLAP : 0)
      : 0;

  return (
    <TouchableOpacity onPress={onOpen} activeOpacity={0.7}>
      <Box
        backgroundColor="card"
        borderRadius="l"
        padding="m"
        flexDirection="row"
        alignItems="center"
        gap="m"
      >
        <Box
          backgroundColor="primary"
          width={40}
          height={40}
          borderRadius="m"
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons name={icon} size={20} color={theme.colors.primaryForeground} />
        </Box>

        <Box flex={1}>
          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="space-between"
            marginBottom="xs"
          >
            <Box>
              <Text variant="captionBold">{title}</Text>{" "}
              <Text variant="caption" color="mutedForeground" fontSize={11}>
                {products.length} {products.length === 1 ? "product" : "products"} • {subtitle}
              </Text>
            </Box>
            <MaterialIcons name="chevron-right" size={20} color={theme.colors.mutedForeground} />
          </Box>

          {shown.length > 0 && (
            <Box flexDirection="row" marginTop="s" height={THUMB} width={stackWidth}>
              {shown.map((p, i) => {
                const uri = imageUri(p);
                return (
                  <Box
                    key={i}
                    position="absolute"
                    left={i * (THUMB - OVERLAP)}
                    width={THUMB}
                    height={THUMB}
                    borderRadius="full"
                    backgroundColor="muted"
                    overflow="hidden"
                    borderWidth={1}
                    borderColor="muted"
                    style={{ zIndex: i }}
                  >
                    {uri ? (
                      <Image source={{ uri }} style={{ width: "100%", height: "100%" }} />
                    ) : (
                      <Box flex={1} alignItems="center" justifyContent="center">
                        <MaterialIcons
                          name="image"
                          size={14}
                          color={theme.colors.mutedForeground}
                        />
                      </Box>
                    )}
                  </Box>
                );
              })}

              {overflow > 0 && (
                <Box
                  position="absolute"
                  left={shown.length * (THUMB - OVERLAP)}
                  width={THUMB}
                  height={THUMB}
                  borderRadius="full"
                  backgroundColor="muted"
                  alignItems="center"
                  justifyContent="center"
                  borderWidth={1}
                  borderColor="muted"
                  style={{ zIndex: shown.length }}
                >
                  <Text variant="captionBold" fontSize={10} color="mutedForeground">
                    +{overflow}
                  </Text>
                </Box>
              )}
            </Box>
          )}
        </Box>
      </Box>
    </TouchableOpacity>
  );
}

const Dot = ({ delay, color }: { delay: number; color: string }) => {
  const y = useSharedValue(0);

  useEffect(() => {
    y.value = withDelay(
      delay,
      withRepeat(withTiming(-7, { duration: 380, easing: Easing.inOut(Easing.quad) }), -1, true),
    );
  }, [delay, y]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  return (
    <Animated.View
      style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }, style]}
    />
  );
};

const TypingDots = memo(({ theme }: { theme: Theme }) => (
  <View style={{ paddingHorizontal: 16, paddingVertical: 8, alignItems: "flex-start" }}>
    <View
      style={{
        backgroundColor: theme.colors.card,
        borderRadius: 20,
        borderBottomLeftRadius: 4,
        paddingHorizontal: 14,
        paddingVertical: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
      }}
    >
      <Dot delay={0} color={theme.colors.primary} />
      <Dot delay={150} color={theme.colors.primary} />
      <Dot delay={300} color={theme.colors.primary} />
    </View>
  </View>
));

TypingDots.displayName = "TypingDots";

const MessageBubble = memo(
  ({ item, onOpenArtifact }: { item: Message; onOpenArtifact?: (id: string) => void }) => {
    const theme = useTheme<Theme>();
    const isUser = item.role === "user";

    const bubbleStyle: ViewStyle = {
      borderBottomRightRadius: isUser ? 4 : 20,
      borderBottomLeftRadius: isUser ? 20 : 4,
    };

    const mdStyles = useMemo(
      () => ({
        body: {
          color: isUser ? theme.colors.primaryForeground : theme.colors.foreground,
          fontSize: 16,
          lineHeight: 22,
        },
        paragraph: { marginTop: 0, marginBottom: 8 },
      }),
      [isUser, theme],
    );

    if (!isUser && item.content.length === 0) return null;

    const sharedProductBlocks = item.content.filter((b) => b.type === "shared_product");
    const artifactBlocks = item.content.filter(
      (b) => b.type === "product_list" || b.type === "deep_search",
    );
    const innerBlocks = item.content.filter((b) => b.type === "text" || b.type === "image_url");

    return (
      <Box marginVertical="s" paddingHorizontal="m" alignItems={isUser ? "flex-end" : "flex-start"}>
        {sharedProductBlocks.map((block, idx) => {
          if (block.type !== "shared_product") return null;
          return (
            <Box
              key={idx}
              marginBottom="s"
              backgroundColor="card"
              borderRadius="l"
              padding="s"
              flexDirection="row"
              alignItems="center"
              maxWidth="80%"
            >
              {block.product.image && (
                <Image
                  source={block.product.image}
                  style={{ width: 24, height: 24, borderRadius: 4, marginRight: 8 }}
                  contentFit="cover"
                  transition={200}
                />
              )}
              <Text variant="caption" numberOfLines={1}>
                {block.product.title}
              </Text>
            </Box>
          );
        })}

        {onOpenArtifact &&
          artifactBlocks.map((block, idx) => {
            if (block.type === "product_list") {
              return (
                <Box key={idx} marginTop="s" width="85%">
                  <Artifact
                    onOpen={() => onOpenArtifact(item.id)}
                    title="Search Results"
                    icon="shopping-bag"
                    products={block.products}
                  />
                </Box>
              );
            }
            if (block.type === "deep_search") {
              return (
                <Box key={idx} marginTop="s" width="85%">
                  <Artifact
                    onOpen={() => onOpenArtifact(item.id)}
                    title="Deep Search Results"
                    icon="auto-awesome"
                    products={block.products}
                  />
                </Box>
              );
            }
            return null;
          })}

        <Box
          maxWidth="85%"
          backgroundColor={isUser ? "primary" : "card"}
          borderRadius="xl"
          padding="m"
          style={bubbleStyle}
        >
          {innerBlocks.map((block, idx) => {
            if (block.type === "image_url") {
              return (
                <Image
                  key={idx}
                  source={{ uri: block.image_url.url }}
                  style={{ width: 200, height: 200, borderRadius: 12, marginBottom: 8 }}
                  contentFit="cover"
                  transition={300}
                />
              );
            }
            if (block.type === "text") {
              return (
                <Markdown key={idx} style={mdStyles}>
                  {block.text}
                </Markdown>
              );
            }
            return null;
          })}
        </Box>
      </Box>
    );
  },
);
MessageBubble.displayName = "MessageBubble";

interface SearchSheetProps {
  sheetRef: React.RefObject<BottomSheetModal | null>;
  products: Product[];
  loading: boolean;
  type: "product_list" | "deep_search";
  stage: "pick" | "attribute" | "similar";
  round: number;
  onSelectProduct: (productId: number) => void;
  onSelectSkip: () => void;
  onSelectAttribute: (attr: string) => void;
  onClose: () => void;
}

function SearchSheet({
  sheetRef,
  products,
  loading,
  type,
  stage,
  round,
  onSelectProduct,
  onSelectSkip,
  onSelectAttribute,
  onClose,
}: SearchSheetProps) {
  const theme = useTheme<Theme>();

  const getImageUri = (item: Product): string | null => {
    if (!item.images) return null;
    try {
      const parsed = typeof item.images === "string" ? JSON.parse(item.images) : item.images;
      const first = Array.isArray(parsed) ? parsed[0] : parsed;
      if (typeof first === "string") return first;
    } catch {
      if (typeof item.images === "string") return item.images;
    }
    return null;
  };

  let title = "Pick a product";
  let subtitle = "Select one you like, or Skip to see different options";

  if (type === "product_list") {
    title = "Search Results";
    subtitle = "Tap any product to view details";
  } else if (stage === "attribute") {
    title = "What do you like?";
    subtitle = "Tell me what to match for similar items";
  } else if (stage === "similar") {
    title = "Similar Items";
    subtitle = "Tap any product to view details";
  }

  const attributes = ["Color", "Fabric", "Fit", "Something else"];

  return (
    <BottomSheetModal
      ref={sheetRef}
      index={0}
      snapPoints={["90%"]}
      enablePanDownToClose
      onDismiss={onClose}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.5} />
      )}
      backgroundStyle={{ backgroundColor: theme.colors.background }}
      handleIndicatorStyle={{ backgroundColor: theme.colors.muted }}
    >
      <View style={{ flex: 1 }}>
        <Box
          flexDirection="row"
          alignItems="center"
          justifyContent="space-between"
          paddingHorizontal="l"
          paddingTop="m"
          marginBottom="s"
        >
          <Box flexDirection="row" alignItems="center" gap="s">
            <Box
              backgroundColor="primary"
              width={28}
              height={28}
              borderRadius="m"
              alignItems="center"
              justifyContent="center"
            >
              <MaterialIcons name="auto-awesome" size={14} color={theme.colors.primaryForeground} />
            </Box>
            <Text variant="bodyBold">{title}</Text>
          </Box>
          <TouchableOpacity onPress={onClose}>
            <MaterialIcons name="close" size={24} color={theme.colors.mutedForeground} />
          </TouchableOpacity>
        </Box>

        <Box paddingHorizontal="l" marginBottom="m" gap="xs">
          {type === "deep_search" && stage !== "similar" && (
            <Box flexDirection="row" gap="xs" marginBottom="xs">
              {[1, 2, 3].map((step) => {
                const stepRound = round;
                const filled = step < stepRound || (step === stepRound && stage === "attribute");
                const active = step === stepRound;
                return (
                  <Box
                    key={step}
                    height={4}
                    flex={1}
                    borderRadius="full"
                    backgroundColor={filled ? "primary" : active ? "primary" : "border"}
                    style={{ opacity: filled ? 1 : active ? 0.5 : 0.25 }}
                  />
                );
              })}
            </Box>
          )}
          <Text variant="caption" color="mutedForeground">
            {subtitle}
          </Text>
        </Box>

        {loading ? (
          <Box flex={1} alignItems="center" justifyContent="center" paddingVertical="xl">
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text variant="caption" color="mutedForeground" marginTop="m">
              Working on it...
            </Text>
          </Box>
        ) : stage === "attribute" ? (
          <Box paddingHorizontal="l" paddingBottom="xl">
            {attributes.map((attr) => (
              <TouchableOpacity
                key={attr}
                onPress={() => onSelectAttribute(attr)}
                style={styles.attributeButton}
              >
                <Box
                  backgroundColor="card"
                  padding="m"
                  borderRadius="m"
                  marginBottom="s"
                  flexDirection="row"
                  alignItems="center"
                  justifyContent="space-between"
                >
                  <Text variant="bodyMedium">{attr}</Text>
                  <MaterialIcons
                    name="chevron-right"
                    size={20}
                    color={theme.colors.mutedForeground}
                  />
                </Box>
              </TouchableOpacity>
            ))}
          </Box>
        ) : products.length === 0 ? (
          <Box flex={1} alignItems="center" justifyContent="center" paddingVertical="xl">
            <MaterialIcons name="search-off" size={48} color={theme.colors.mutedForeground} />
            <Text variant="bodyBold" marginTop="m">
              No results found
            </Text>
            <Text variant="caption" color="mutedForeground" marginTop="s" textAlign="center">
              Try different keywords
            </Text>
          </Box>
        ) : (
          <>
            <BottomSheetScrollView
              style={styles.scrollContainer}
              contentContainerStyle={styles.scrollContent}
            >
              <View style={[styles.grid, { justifyContent: "space-between" }]}>
                {products.map((item) => (
                  <View
                    key={item.id}
                    style={{ width: "48%", marginBottom: 16, opacity: loading ? 0.5 : 1 }}
                  >
                    <ProductCard
                      id={item.id.toString()}
                      image={getImageUri(item)}
                      title={item.title}
                      price={item.price}
                      currency={item.currency}
                      onPress={() => onSelectProduct(item.id)}
                    />
                  </View>
                ))}
              </View>
            </BottomSheetScrollView>
            {type === "deep_search" && stage === "pick" && (
              <Box
                padding="m"
                backgroundColor="background"
                borderTopWidth={1}
                borderTopColor="border"
                style={styles.footer}
              >
                <Button
                  label="Skip"
                  variant="outline"
                  onPress={onSelectSkip}
                  disabled={loading}
                  block
                />
              </Box>
            )}
          </>
        )}
      </View>
    </BottomSheetModal>
  );
}

export default function Spotlight() {
  const { user } = useAuth();
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ threadId?: string; sharedProduct?: string }>();

  const queryClient = useQueryClient();
  const threadId = params.threadId || null;
  const navigation = useNavigation();
  const { show } = usePaywall();

  const [isTyping, setIsTyping] = useState(false);
  const [draft, setDraft] = useState({
    text: "",
    imageUri: null as string | null,
    height: 48 as number | undefined,
  });
  const deepSearchToggle = useDisclosure();

  type DeepSearchSession = {
    runId: string;
    msgId: string;
  };
  const [activeDeepSearch, setActiveDeepSearch] = useState<DeepSearchSession | null>(null);

  const [sheetView, setSheetView] = useState<{
    type: "active" | "historical";
    msgId?: string;
  } | null>(null);

  const searchSheetRef = useRef<BottomSheetModal>(null);
  const esRef = useRef<{ close: () => void } | null>(null);
  const flashListRef = useRef<FlashListRef<Message>>(null);

  const sharedProduct = useMemo<SharedProduct | null>(() => {
    if (!params.sharedProduct) return null;
    try {
      return JSON.parse(params.sharedProduct);
    } catch {
      return null;
    }
  }, [params.sharedProduct]);

  const sharedProductAnim = useSharedValue(0);

  const {
    data: history,
    isLoading: loading,
    isError: isHistoryError,
    refetch: refetchHistory,
    isRefetching: isRefetchingHistory,
  } = useQuery({
    queryKey: ["chat-history", threadId],
    queryFn: async () => (await http.get(`${AGENT_URL}/api/chat/history?id=${threadId}`)).data,
    enabled: !!threadId,
    retry: false,
  });

  const { mutateAsync: startDeepSearchMut, isPending: isStartingDeepSearch } = useMutation({
    mutationFn: async ({ userMsg, tid }: { userMsg: Message; tid: string }) => {
      const res = await http.post(`${AGENT_URL}/api/workflow/deep-search`, {
        threadId: tid,
        inputData: {
          userPrompt: userMsg.content.find((b) => b.type === "text")?.text ?? "",
          currency: user?.Region,
          gender: user?.Gender,
        },
      });
      return res.data;
    },
  });

  const { mutateAsync: resumeDeepSearchMut, isPending: isResumingDeepSearch } = useMutation({
    mutationFn: async ({
      runId,
      resumeData,
    }: {
      runId: string;
      resumeData: Record<string, unknown>;
    }) => {
      const res = await http.post(`${AGENT_URL}/api/workflow/deep-search/resume`, {
        runId,
        threadId: threadId || "",
        resumeData,
      });
      return res.data;
    },
  });

  useEffect(() => () => esRef.current?.close(), []);

  useEffect(() => {
    if (history?.title) navigation.setOptions({ title: history.title });
  }, [history?.title, navigation]);

  useEffect(() => {
    sharedProductAnim.value = withSpring(sharedProduct ? 1 : 0);
  }, [sharedProduct, sharedProductAnim]);

  const messages: Message[] = useMemo(() => history?.messages ?? [], [history?.messages]);

  const send = async (tid: string): Promise<void> => {
    if ((!draft.text.trim() && !draft.imageUri) || isTyping) return;

    const userContent: ContentBlock[] = [];
    if (draft.text.trim()) userContent.push({ type: "text", text: draft.text.trim() });
    if (draft.imageUri) userContent.push({ type: "image_url", image_url: { url: draft.imageUri } });
    if (sharedProduct) userContent.push({ type: "shared_product", product: sharedProduct });

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: userContent,
    };

    queryClient.setQueryData(
      ["chat-history", tid],
      (old: { messages: Message[]; title?: string } | undefined) => ({
        ...old,
        messages: [...(old?.messages || []), userMsg],
      }),
    );

    setDraft({ text: "", imageUri: null, height: 48 });

    if (deepSearchToggle.isOpen) {
      searchSheetRef.current?.present();

      try {
        const data = await startDeepSearchMut({ userMsg, tid });
        const disc = data.suspendPayload?.["discovery"];
        if (data.status !== "suspended" || disc?.phase !== "pick") {
          toast.error("Failed to start deep search");
          searchSheetRef.current?.dismiss();
          return;
        }

        const dsId = `ds-${crypto.randomUUID()}`;

        queryClient.setQueryData(
          ["chat-history", tid],
          (old: { messages: Message[]; title?: string } | undefined) => ({
            ...old,
            messages: [
              ...(old?.messages || []),
              {
                id: dsId,
                role: "assistant",
                content: [
                  {
                    type: "deep_search",
                    runId: data.runId,
                    stage: "pick",
                    round: disc.round ?? 1,
                    products: disc.products ?? [],
                  },
                ],
              },
            ],
          }),
        );

        setActiveDeepSearch({
          runId: data.runId,
          msgId: dsId,
        });
        setSheetView({ type: "active" });
      } catch (err) {
        handleError(err);
        searchSheetRef.current?.dismiss();
      }
      return;
    }
    streamChat(userMsg, tid);
  };

  const handleError = (err: unknown) => {
    if (err instanceof AxiosError) {
      if (err.response?.status === 429) {
        show(MSG.PAYWALL.DEEP_SEARCH);
      } else {
        const msg = err.response?.data?.error || err.response?.data?.message || err.message;
        toast.error(msg || "Something went wrong.");
      }
    } else {
      toast.error(
        (err instanceof Error ? err.message : String(err)) || "An unexpected error occurred.",
      );
    }
  };

  const abort = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      setIsTyping(false);
    }
  }, []);

  const streamChat = async (userMsg: Message, tid: string) => {
    setIsTyping(true);
    const assistantId = crypto.randomUUID();

    queryClient.setQueryData(
      ["chat-history", tid],
      (old: { messages: Message[]; title?: string } | undefined) => ({
        ...old,
        messages: [...(old?.messages || []), { id: assistantId, role: "assistant", content: [] }],
      }),
    );

    try {
      const authHeaders = await getAuthHeaders();
      const es = new EventSource<"remaining">(`${AGENT_URL}/api/chat`, {
        headers: { "Content-Type": "application/json", ...authHeaders },
        method: "POST",
        body: JSON.stringify({
          messages: [
            {
              role: "user",
              content: userMsg.content.map((b) => {
                if (b.type === "text") return { type: "text", text: b.text };
                if (b.type === "image_url")
                  return { type: "image_url", image_url: { url: b.image_url.url } };
                if (b.type === "shared_product")
                  return { type: "shared_product", product: b.product };
                return b;
              }),
            },
          ],
          threadId: tid,
          context: {
            userName: user?.Name,
            userGender: user?.Gender,
            userCurrency: user?.Region,
          },
        }),
      });
      esRef.current = es;

      es.addEventListener("message", (e) => {
        if (e.data === "[DONE]") {
          es.close();
          setIsTyping(false);
          return;
        }
        if (!e.data) return;
        try {
          const data = JSON.parse(e.data);
          const choice = data.choices?.[0]?.delta;
          if (choice?.type === "text") {
            queryClient.setQueryData(
              ["chat-history", tid],
              (old: { messages: Message[]; title?: string } | undefined) => ({
                ...old,
                messages: (old?.messages || []).map((m: Message) => {
                  if (m.id !== assistantId) return m;
                  const existing = m.content.find((b: ContentBlock) => b.type === "text");
                  if (existing) {
                    return {
                      ...m,
                      content: m.content.map((b: ContentBlock) =>
                        b.type === "text" ? { ...b, text: b.text + choice.content } : b,
                      ),
                    };
                  }
                  return {
                    ...m,
                    content: [...m.content, { type: "text" as const, text: choice.content }],
                  };
                }),
              }),
            );
          } else if (choice?.type === "tool_result" && choice?.tool_name === "searchTool") {
            const products: Product[] = choice.result || [];
            queryClient.setQueryData(
              ["chat-history", tid],
              (old: { messages: Message[]; title?: string } | undefined) => ({
                ...old,
                messages: (old?.messages || []).map((m: Message) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        content: [
                          ...m.content,
                          { type: "product_list" as const, source: "search" as const, products },
                        ],
                      }
                    : m,
                ),
              }),
            );
          }
        } catch {
          // malformed SSE frame — skip
        }
      });

      es.addEventListener("error", (e) => {
        es.close();
        setIsTyping(false);
        const currentData = queryClient.getQueryData(["chat-history", tid]) as
          | { messages: Message[]; title?: string }
          | undefined;
        const currentMessages = currentData?.messages || [];
        const hasText = currentMessages
          .find((m: Message) => m.id === assistantId)
          ?.content.some((b: ContentBlock) => b.type === "text");
        if (hasText) return;

        queryClient.setQueryData(
          ["chat-history", tid],
          (old: { messages: Message[]; title?: string } | undefined) => ({
            ...old,
            messages: (old?.messages || []).filter((m: Message) => m.id !== assistantId),
          }),
        );

        const status = (e as ErrorEvent).xhrStatus;
        if (status === 429) show(MSG.PAYWALL.CHAT);
        else if (status === 401) toast.error("Session expired. Please log in again.");
        else toast.error("Connection failed. Please check your internet and try again.");
      });
    } catch (err) {
      handleError(err);
      setIsTyping(false);
    }
  };

  const handleResumeSuccess = (
    data: {
      status?: string;
      suspendPayload?: Record<string, { phase?: string; round?: number; products?: Product[] }>;
      result?: { recommendations?: Product[] };
    },
    msgId: string,
  ) => {
    const disc = data.suspendPayload?.["discovery"];
    if (data.status === "suspended" && disc) {
      const nextStage = disc.phase === "attribute" ? "attribute" : "pick";
      const nextRound = disc.round ?? 1;
      const nextProducts = disc.products ?? [];

      queryClient.setQueryData(
        ["chat-history", threadId],
        (old: { messages: Message[]; title?: string } | undefined) => ({
          ...old,
          messages: (old?.messages || []).map((m: Message) =>
            m.id === msgId
              ? {
                  ...m,
                  content: m.content.map((b) =>
                    b.type === "deep_search"
                      ? { ...b, stage: nextStage, round: nextRound, products: nextProducts }
                      : b,
                  ),
                }
              : m,
          ),
        }),
      );
    } else if (data.status === "success") {
      const recs: Product[] = data.result?.recommendations ?? [];

      queryClient.setQueryData(
        ["chat-history", threadId],
        (old: { messages: Message[]; title?: string } | undefined) => ({
          ...old,
          messages: (old?.messages || []).map((m: Message) =>
            m.id === msgId
              ? {
                  ...m,
                  content: m.content.map((b) =>
                    b.type === "deep_search" ? { ...b, stage: "similar", products: recs } : b,
                  ),
                }
              : m,
          ),
        }),
      );
      searchSheetRef.current?.dismiss();
      setActiveDeepSearch(null);
    } else {
      searchSheetRef.current?.dismiss();
      setActiveDeepSearch(null);
    }
  };

  const skip = async () => {
    if (!activeDeepSearch) return;
    try {
      const data = await resumeDeepSearchMut({
        runId: activeDeepSearch.runId,
        resumeData: { action: "skip" },
      });
      handleResumeSuccess(data, activeDeepSearch.msgId);
    } catch (err) {
      handleError(err);
    }
  };

  const selectAttribute = async (attr: string) => {
    if (!activeDeepSearch) return;
    try {
      const data = await resumeDeepSearchMut({
        runId: activeDeepSearch.runId,
        resumeData: { action: "attribute", attribute: attr },
      });
      handleResumeSuccess(data, activeDeepSearch.msgId);
    } catch (err) {
      handleError(err);
    }
  };

  const openArtifact = useCallback(
    (id: string) => {
      const msg = messages.find((m) => m.id === id);
      const block = msg?.content.find((b) => b.type === "deep_search" || b.type === "product_list");
      if (!block) return;

      if (activeDeepSearch?.msgId === id) {
        setSheetView({ type: "active" });
      } else {
        setSheetView({ type: "historical", msgId: id });
      }
      searchSheetRef.current?.present();
    },
    [messages, activeDeepSearch?.msgId],
  );

  const activeBlock = useMemo(() => {
    const msgId = sheetView?.type === "active" ? activeDeepSearch?.msgId : sheetView?.msgId;
    if (!msgId) return null;

    const msg = messages.find((m) => m.id === msgId);
    const block = msg?.content.find(
      (b) => b.type === "deep_search" || b.type === "product_list",
    ) as Extract<ContentBlock, { type: "deep_search" | "product_list" }> | undefined;

    if (block) {
      return {
        type: block.type,
        stage: block.type === "deep_search" ? block.stage : "pick",
        round: block.type === "deep_search" ? block.round : 1,
        products: block.products,
      };
    }
    return null;
  }, [sheetView, activeDeepSearch?.msgId, messages]);

  const sheetStage: "pick" | "attribute" | "similar" =
    activeBlock?.type === "deep_search" ? activeBlock.stage : "pick";

  const animatedSharedProductStyle = useAnimatedStyle(() => ({
    opacity: sharedProductAnim.value,
    transform: [{ translateY: (1 - sharedProductAnim.value) * 10 }],
    marginBottom: sharedProductAnim.value > 0 ? 12 : 0,
  }));

  const currencySymbol = getCurrencySymbol(user?.Region || "INR");
  const suggestPrompts = [
    "Find me casual summer outfits",
    `Show me formal wear under ${currencySymbol}3000`,
  ];

  // Screen owns all navigation decisions
  const handleSend = async () => {
    if (isTyping) {
      abort();
      return;
    }
    Keyboard.dismiss();
    let tid = threadId;
    if (!tid) {
      tid = crypto.randomUUID();
      router.replace(`/spotlight?threadId=${tid}`);
    }
    await send(tid);
  };

  const handleSelectProduct = async (productId: number) => {
    if (!activeDeepSearch || sheetView?.type === "historical") {
      router.push(`/product/${productId}`);
      return;
    }

    // Check if the current stage is "similar" to redirect instead of resume
    if (activeBlock?.stage === "similar") {
      router.push(`/product/${productId}`);
      return;
    }

    try {
      const data = await resumeDeepSearchMut({
        runId: activeDeepSearch.runId,
        resumeData: { action: "select", productId: String(productId) },
      });
      handleResumeSuccess(data, activeDeepSearch.msgId);
    } catch (err) {
      handleError(err);
    }
  };

  if (loading && !messages.length) return <Skeleton />;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right"]}
    >
      <DesktopContainer maxWidth={700}>
        <FlashList
          ref={flashListRef}
          data={messages}
          renderItem={({ item }) => <MessageBubble item={item} onOpenArtifact={openArtifact} />}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 100, paddingTop: 20 }}
          onContentSizeChange={() =>
            setTimeout(() => flashListRef.current?.scrollToEnd({ animated: true }), 100)
          }
          ListFooterComponent={isTyping ? <TypingDots theme={theme} /> : null}
          ListEmptyComponent={
            <Box
              flex={1}
              alignItems="center"
              justifyContent="center"
              padding="xl"
              style={{ marginTop: 60 }}
            >
              {isHistoryError ? (
                <Box alignItems="center" gap="m" width="100%">
                  <Text variant="body" color="destructive" textAlign="center" alignSelf="stretch">
                    Failed to load chat history.
                  </Text>
                  <Button
                    label="Retry"
                    variant="outline"
                    onPress={() => refetchHistory()}
                    isLoading={isRefetchingHistory}
                    style={{ alignSelf: "center" }}
                  />
                </Box>
              ) : (
                <>
                  <CatSvg width={180} height={180} />
                  <Text variant="header" marginTop="m">
                    Hi! I&apos;m Tokio
                  </Text>
                  <Text
                    variant="body"
                    textAlign="center"
                    color="mutedForeground"
                    marginVertical="m"
                  >
                    Your AI fashion stylist. Ask me anything about fashion!
                  </Text>
                  <Box width="100%" gap="s">
                    {suggestPrompts.map((t) => (
                      <TouchableOpacity
                        key={t}
                        onPress={() => {
                          setDraft((prev) => ({ ...prev, text: t, height: undefined }));
                        }}
                      >
                        <Box backgroundColor="card" padding="m" borderRadius="l">
                          <Text variant="caption">{t}</Text>
                        </Box>
                      </TouchableOpacity>
                    ))}
                  </Box>
                </>
              )}
            </Box>
          }
        />
      </DesktopContainer>

      <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom + 50 }}>
        <DesktopContainer maxWidth={700}>
          <Box backgroundColor="background" padding="m">
            {sharedProduct && (
              <Animated.View style={animatedSharedProductStyle}>
                <Box
                  flexDirection="row"
                  backgroundColor="card"
                  borderRadius="l"
                  padding="s"
                  alignItems="center"
                >
                  {sharedProduct.image && (
                    <Image
                      source={sharedProduct.image}
                      style={{ width: 32, height: 32, borderRadius: 4, marginRight: 8 }}
                    />
                  )}
                  <Text variant="caption" flex={1} numberOfLines={1}>
                    {sharedProduct.title}
                  </Text>
                  <TouchableOpacity onPress={() => router.replace("/spotlight")}>
                    <MaterialIcons name="close" size={18} color={theme.colors.mutedForeground} />
                  </TouchableOpacity>
                </Box>
              </Animated.View>
            )}

            {draft.imageUri && (
              <Box marginBottom="s" flexDirection="row" alignItems="center">
                <Image source={draft.imageUri} style={{ width: 60, height: 60, borderRadius: 4 }} />
                <TouchableOpacity
                  onPress={() => setDraft((prev) => ({ ...prev, imageUri: null }))}
                  style={{ marginLeft: 8 }}
                >
                  <MaterialIcons name="close" size={20} color={theme.colors.mutedForeground} />
                </TouchableOpacity>
              </Box>
            )}

            <Box marginBottom="s" flexDirection="row" alignItems="center" gap="s">
              <TouchableOpacity
                onPress={() => deepSearchToggle.toggle()}
                activeOpacity={0.8}
                disabled={isTyping}
              >
                <Box
                  flexDirection="row"
                  alignItems="center"
                  gap="xs"
                  backgroundColor={deepSearchToggle.isOpen ? "primary" : "muted"}
                  paddingHorizontal="m"
                  paddingVertical="xs"
                  borderRadius="full"
                >
                  <MaterialIcons
                    name="auto-awesome"
                    size={14}
                    color={
                      deepSearchToggle.isOpen
                        ? theme.colors.primaryForeground
                        : theme.colors.foreground
                    }
                  />
                  <Text
                    variant="captionBold"
                    color={deepSearchToggle.isOpen ? "primaryForeground" : "foreground"}
                    fontSize={11}
                    style={{ textTransform: "uppercase", letterSpacing: 0.5 }}
                  >
                    Deep Search {deepSearchToggle.isOpen ? "ON" : "OFF"}
                  </Text>
                </Box>
              </TouchableOpacity>
            </Box>

            <Box flexDirection="row" alignItems="flex-end" gap="s">
              <TouchableOpacity
                onPressOut={async () => {
                  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
                  if (status !== "granted") return;
                  const result = await ImagePicker.launchImageLibraryAsync({
                    mediaTypes: ["images"],
                    quality: 0.7,
                    base64: true,
                  });
                  if (!result.canceled && result.assets[0]?.base64)
                    setDraft((prev) => ({
                      ...prev,
                      imageUri: `data:image/jpeg;base64,${result.assets[0].base64}`,
                    }));
                }}
                style={[styles.iconButton, { backgroundColor: theme.colors.muted }]}
              >
                <MaterialIcons name="add" size={22} color={theme.colors.foreground} />
              </TouchableOpacity>

              <Box
                flex={1}
                flexDirection="row"
                backgroundColor="input"
                borderRadius="l"
                paddingHorizontal="s"
                alignItems="flex-end"
              >
                <TextInput
                  style={[
                    styles.input,
                    {
                      height: draft.height ? Math.min(draft.height, 120) : undefined,
                      color: theme.colors.foreground,
                    },
                  ]}
                  value={draft.text}
                  onChangeText={(t) => setDraft((prev) => ({ ...prev, text: t }))}
                  onContentSizeChange={(e) =>
                    setDraft((prev) => ({ ...prev, height: e.nativeEvent.contentSize.height }))
                  }
                  placeholder="Message Tokio..."
                  placeholderTextColor={theme.colors.mutedForeground}
                  multiline
                  onKeyPress={(e) => {
                    const event = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                    if (Platform.OS === "web" && event.key === "Enter" && event.shiftKey) {
                      e.preventDefault();
                      if (draft.text.trim() || draft.imageUri || isTyping) {
                        handleSend();
                      }
                    }
                  }}
                />
                <TouchableOpacity
                  onPressOut={handleSend}
                  disabled={!draft.text.trim() && !draft.imageUri && !isTyping}
                  style={[
                    styles.sendButton,
                    {
                      backgroundColor:
                        draft.text.trim() || draft.imageUri || isTyping
                          ? theme.colors.primary
                          : theme.colors.muted,
                    },
                  ]}
                >
                  <View>
                    <MaterialIcons
                      name={isTyping ? "stop" : "arrow-upward"}
                      size={20}
                      color={theme.colors.primaryForeground}
                    />
                  </View>
                </TouchableOpacity>
              </Box>
            </Box>
          </Box>
        </DesktopContainer>
      </KeyboardStickyView>

      <SearchSheet
        sheetRef={searchSheetRef}
        type={activeBlock?.type ?? "product_list"}
        products={activeBlock?.products ?? []}
        loading={isStartingDeepSearch || isResumingDeepSearch}
        stage={sheetStage}
        round={activeBlock?.type === "deep_search" ? activeBlock.round : 1}
        onSelectProduct={handleSelectProduct}
        onSelectSkip={skip}
        onSelectAttribute={selectAttribute}
        onClose={() => {}}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  input: {
    flex: 1,
    fontSize: 16,
    fontFamily: "Poppins_400Regular",
    paddingVertical: 12,
    textAlignVertical: "top",
    minWidth: 0,
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
    marginLeft: 4,
    flexShrink: 0,
    zIndex: 10,
    elevation: 2,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  attributeButton: {
    width: "100%",
  },
  footer: {
    paddingBottom: 40,
  },
});

function Skeleton() {
  return (
    <Box flex={1} backgroundColor="background" testID="chat-skeleton">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 20, paddingTop: 60 }}
      >
        {[1, 2, 3].map((i) => (
          <Box key={i} marginBottom="l" paddingHorizontal="m">
            {/* User message skeleton */}
            <Box alignSelf="flex-end" maxWidth="80%" marginBottom="m">
              <Box
                backgroundColor="primary"
                padding="m"
                borderRadius="l"
                opacity={0.3}
                style={{ borderBottomRightRadius: 4 }}
              >
                <Shimmer height={16} width={120} borderRadius={4} />
              </Box>
            </Box>

            {/* Assistant message skeleton */}
            <Box alignSelf="flex-start" maxWidth="85%">
              <Box
                backgroundColor="card"
                padding="m"
                borderRadius="l"
                borderWidth={0}
                borderColor="transparent"
                style={{ borderBottomLeftRadius: 4 }}
              >
                <Shimmer height={16} width={200} borderRadius={4} style={{ marginBottom: 8 }} />
                <Shimmer height={16} width={150} borderRadius={4} />
              </Box>
            </Box>
          </Box>
        ))}
      </ScrollView>
    </Box>
  );
}
