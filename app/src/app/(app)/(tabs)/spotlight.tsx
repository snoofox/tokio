import React, { useRef, useMemo, memo, useState, useEffect, useCallback } from "react";
import { TextInput, StyleSheet, TouchableOpacity, Keyboard } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from "react-native-reanimated";
import { FlashList, FlashListRef } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { useLocalSearchParams, router, useNavigation } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Box, Text } from "@/components/ui/primitives";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Theme } from "@/theme";
import { useAuth } from "@/ctx/auth";
import { Message, SharedProduct, DeepSearchState, ContentBlock, Product } from "@/types/chat";
import { MessageBubble } from "@/components/spotlight/message-bubble";
import { TypingDots } from "@/components/spotlight/typing-dots";
import { SearchSheet } from "@/components/spotlight/search-sheet";
import { Paywall } from "@/components/ui/paywall";
import { Shimmer } from "@/components/ui/shimmer";
import CatSvg from "@/assets/svg/undraw_cat.svg";
import { DesktopContainer } from "@/components/ui/container";
import { useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import EventSource, { ErrorEvent } from "react-native-sse";
import http, { getAuthHeaders } from "@/libs/http";
import { AGENT_URL } from "@/utils/cfg";

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
};

function axiosErrMsg(err: unknown): string {
  if (err instanceof AxiosError)
    return err.response?.data?.error || err.response?.data?.message || err.message;
  if (err instanceof Error) return err.message;
  return "An unexpected error occurred.";
}

const EmptyState = memo(
  ({ setInput, prompts }: { setInput: (v: string) => void; prompts: string[] }) => (
    <Box
      flex={1}
      alignItems="center"
      justifyContent="center"
      padding="xl"
      style={{ marginTop: 60 }}
    >
      <CatSvg width={180} height={180} />
      <Text variant="header" marginTop="m">
        Hi! I&apos;m Tokio
      </Text>
      <Text variant="body" textAlign="center" color="mutedForeground" marginVertical="m">
        Your AI fashion stylist. Ask me anything about fashion!
      </Text>
      <Box width="100%" gap="s">
        {prompts.map((t) => (
          <TouchableOpacity key={t} onPress={() => setInput(t)}>
            <Box backgroundColor="card" padding="m" borderRadius="l">
              <Text variant="caption">{t}</Text>
            </Box>
          </TouchableOpacity>
        ))}
      </Box>
    </Box>
  ),
);
EmptyState.displayName = "EmptyState";

export default function Spotlight() {
  const { user } = useAuth();
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ threadId?: string; sharedProduct?: string }>();

  const threadId = params.threadId || null;

  const sharedProduct = useMemo<SharedProduct | null>(() => {
    if (!params.sharedProduct) return null;
    try {
      return JSON.parse(params.sharedProduct);
    } catch {
      return null;
    }
  }, [params.sharedProduct]);

  const [liveMessages, setLiveMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [remainingChat, setRemainingChat] = useState<number | null>(null);
  const [remainingDeepSearch, setRemainingDeepSearch] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [useDeepSearch, setUseDeepSearch] = useState(false);
  const [inputHeight, setInputHeight] = useState<number | undefined>(48);
  const [deepSearch, setDeepSearch] = useState<DeepSearchState | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [sheetLoading, setSheetLoading] = useState(false);

  const esRef = useRef<{ close: () => void } | null>(null);

  useEffect(() => () => esRef.current?.close(), []);

  const navigation = useNavigation();

  const { data: history, isLoading: loading } = useQuery({
    queryKey: ["chat-history", threadId],
    queryFn: async () => (await http.get(`${AGENT_URL}/api/chat/history?id=${threadId}`)).data,
    enabled: !!threadId && liveMessages.length === 0,
    retry: false,
  });

  useEffect(() => {
    if (history?.title) navigation.setOptions({ title: history.title });
  }, [history?.title, navigation]);

  const messages = useMemo(() => {
    if (!threadId) return [];
    const hist: Message[] = history?.messages ?? [];
    const histIds = new Set(hist.map((m) => m.id));
    return [...hist, ...liveMessages.filter((m) => !histIds.has(m.id))];
  }, [threadId, history?.messages, liveMessages]);

  const remainingChat_ = remainingChat ?? history?.remaining;

  const send = async (tid: string): Promise<void> => {
    if ((!input.trim() && !pendingImage) || isTyping) return;

    const userContent: ContentBlock[] = [];
    if (input.trim()) userContent.push({ type: "text", text: input.trim() });
    if (pendingImage) userContent.push({ type: "image_url", image_url: { url: pendingImage } });
    if (sharedProduct) userContent.push({ type: "shared_product", product: sharedProduct });

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: userContent,
    };

    setLiveMessages((prev) => [...prev, userMsg]);
    setInput("");
    setPendingImage(null);
    setInputHeight(48);

    if (useDeepSearch) {
      await startDeepSearch(userMsg, tid);
      return;
    }
    streamChat(userMsg, tid);
  };

  const startDeepSearch = async (userMsg: Message, tid: string): Promise<void> => {
    setSheetLoading(true);
    setSheetVisible(true);
    try {
      const res = await http.post(`${AGENT_URL}/api/workflow/deep-search`, {
        threadId: tid,
        inputData: {
          userPrompt: userMsg.content.find((b) => b.type === "text")?.text ?? "",
          currency: user?.Region,
          gender: user?.Gender,
        },
      });

      if (typeof res.data.remaining === "number") setRemainingDeepSearch(res.data.remaining);

      const disc = res.data.suspendPayload?.["discovery"];
      if (res.data.status !== "suspended" || disc?.phase !== "pick") {
        setError("Failed to start deep search");
        setSheetVisible(false);
        return;
      }

      const dsId = `ds-${Date.now()}`;
      setLiveMessages((prev) => [
        ...prev,
        {
          id: dsId,
          role: "assistant",
          content: [
            {
              type: "deep_search" as const,
              runId: res.data.runId,
              stage: "pick" as const,
              round: disc.round ?? 1,
              products: disc.products ?? [],
            },
          ],
        },
      ]);
      setDeepSearch({ msgId: dsId, runId: res.data.runId });
    } catch (err) {
      if (err instanceof AxiosError && err.response?.status === 429) setShowPaywall(true);
      else setError(axiosErrMsg(err));
      setSheetVisible(false);
    } finally {
      setSheetLoading(false);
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
    const assistantId = (Date.now() + 1).toString();
    setLiveMessages((prev) => [...prev, { id: assistantId, role: "assistant", content: [] }]);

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

      es.addEventListener("remaining", (e) => {
        if (e.data) setRemainingChat(Number(e.data));
      });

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
            setLiveMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantId) return m;
                const existing = m.content.find((b) => b.type === "text");
                if (existing) {
                  return {
                    ...m,
                    content: m.content.map((b) =>
                      b.type === "text" ? { ...b, text: b.text + choice.content } : b,
                    ),
                  };
                }
                return {
                  ...m,
                  content: [...m.content, { type: "text" as const, text: choice.content }],
                };
              }),
            );
          } else if (choice?.type === "tool_result" && choice?.tool_name === "searchTool") {
            const products: Product[] = choice.result || [];
            setLiveMessages((prev) =>
              prev.map((m) =>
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
            );
          }
        } catch {
          // malformed SSE frame — skip
        }
      });

      es.addEventListener("error", (e) => {
        es.close();
        setIsTyping(false);
        const hasText = liveMessages
          .find((m) => m.id === assistantId)
          ?.content.some((b) => b.type === "text");
        if (hasText) return;
        setLiveMessages((prev) => prev.filter((m) => m.id !== assistantId));
        const status = (e as ErrorEvent).xhrStatus;
        if (status === 429) setShowPaywall(true);
        else if (status === 401) setError("Session expired. Please log in again.");
        else setError("Connection failed. Please check your internet and try again.");
      });
    } catch (err) {
      setError(axiosErrMsg(err));
      setIsTyping(false);
    }
  };

  const resumeDeepSearch = useCallback(
    async (resumeData: Record<string, unknown>) => {
      if (!deepSearch) return;
      setSheetLoading(true);
      try {
        const res = await http.post(`${AGENT_URL}/api/workflow/deep-search/resume`, {
          runId: deepSearch.runId,
          threadId: threadId || "",
          resumeData,
        });
        const disc = res.data.suspendPayload?.["discovery"];

        if (res.data.status === "suspended" && disc) {
          if (disc.phase === "attribute") {
            setLiveMessages((prev) =>
              prev.map((m) =>
                m.id === deepSearch.msgId
                  ? {
                      ...m,
                      content: m.content.map((b) =>
                        b.type === "deep_search"
                          ? { ...b, stage: "attribute" as const, round: disc.round, products: [] }
                          : b,
                      ),
                    }
                  : m,
              ),
            );
          } else {
            setLiveMessages((prev) =>
              prev.map((m) =>
                m.id === deepSearch.msgId
                  ? {
                      ...m,
                      content: m.content.map((b) =>
                        b.type === "deep_search"
                          ? {
                              ...b,
                              stage: "pick" as const,
                              round: disc.round,
                              products: disc.products ?? [],
                            }
                          : b,
                      ),
                    }
                  : m,
              ),
            );
          }
        } else if (res.data.status === "success") {
          const recs: Product[] = res.data.result?.recommendations ?? [];
          setLiveMessages((prev) =>
            prev.map((m) =>
              m.id === deepSearch.msgId
                ? {
                    ...m,
                    content: m.content.map((b) =>
                      b.type === "deep_search"
                        ? { ...b, stage: "similar" as const, products: recs }
                        : b,
                    ),
                  }
                : m,
            ),
          );
          setSheetVisible(false);
        } else {
          setSheetVisible(false);
        }
      } catch (err) {
        if (err instanceof AxiosError && err.response?.status === 429) setShowPaywall(true);
        else setError(axiosErrMsg(err));
      } finally {
        setSheetLoading(false);
      }
    },
    [deepSearch, threadId],
  );

  const selectProduct = useCallback(
    (productId: number): number | null => {
      if (!deepSearch) return null;
      const block = messages
        .find((m) => m.id === deepSearch.msgId)
        ?.content.find((b) => b.type === "deep_search" || b.type === "product_list");

      if (!block) return null;
      if (block.type === "product_list") return productId;
      if (block.type === "deep_search" && block.stage === "similar") return productId;

      resumeDeepSearch({ action: "select", productId: String(productId) });
      return null;
    },
    [deepSearch, messages, resumeDeepSearch],
  );

  const skip = useCallback(() => resumeDeepSearch({ action: "skip" }), [resumeDeepSearch]);

  const selectAttribute = useCallback(
    (attr: string) => resumeDeepSearch({ action: "attribute", attribute: attr }),
    [resumeDeepSearch],
  );

  const openArtifact = useCallback(
    (id: string) => {
      const msg = messages.find((m) => m.id === id);
      const block = msg?.content.find((b) => b.type === "deep_search" || b.type === "product_list");
      if (!block) return;
      if (block.type === "deep_search") {
        setDeepSearch({ msgId: id, runId: block.runId });
      } else {
        setDeepSearch({ msgId: id, runId: id });
      }
      setSheetVisible(true);
    },
    [messages],
  );

  const activeBlock = deepSearch
    ? (messages
        .find((m) => m.id === deepSearch.msgId)
        ?.content.find((b) => b.type === "deep_search" || b.type === "product_list") as
        | Extract<ContentBlock, { type: "deep_search" | "product_list" }>
        | undefined)
    : undefined;

  const sheetStage: "pick" | "attribute" | "similar" =
    activeBlock?.type === "deep_search" ? activeBlock.stage : "pick";

  const spotlight = {
    messages,
    isTyping,
    error,
    showPaywall,
    remainingChat: remainingChat_,
    remainingDeepSearch,
    input,
    pendingImage,
    useDeepSearch,
    inputHeight,
    deepSearch,
    sheetVisible,
    sheetLoading,
    loading,
    sheetStage,
    setInput,
    setPendingImage,
    setUseDeepSearch,
    setInputHeight,
    setSheetVisible,
    setError,
    setShowPaywall,
    send,
    abort,
    selectProduct,
    skip,
    selectAttribute,
    openArtifact,
  };

  const flashListRef = useRef<FlashListRef<Message>>(null);
  const sharedProductAnim = useSharedValue(0);

  React.useEffect(() => {
    sharedProductAnim.value = withSpring(sharedProduct ? 1 : 0);
  }, [sharedProduct, sharedProductAnim]);

  const animatedSharedProductStyle = useAnimatedStyle(() => ({
    opacity: sharedProductAnim.value,
    transform: [{ translateY: (1 - sharedProductAnim.value) * 10 }],
    marginBottom: sharedProductAnim.value > 0 ? 12 : 0,
  }));

  const currencySymbol = CURRENCY_SYMBOLS[user?.Region || "INR"] ?? "₹";
  const suggestPrompts = [
    "Find me casual summer outfits",
    `Show me formal wear under ${currencySymbol}3000`,
  ];

  // Screen owns all navigation decisions
  const handleSend = async () => {
    if (spotlight.isTyping) {
      spotlight.abort();
      return;
    }
    Keyboard.dismiss();
    let tid = threadId;
    if (!tid) {
      tid = crypto.randomUUID();
      router.replace(`/spotlight?threadId=${tid}`);
    }
    await spotlight.send(tid);
  };

  const handleSelectProduct = (productId: number) => {
    const id = spotlight.selectProduct(productId);
    if (id !== null) router.push(`/product/${id}`);
  };

  if (spotlight.loading && !spotlight.messages.length) return <Skeleton />;

  const renderedActiveBlock = spotlight.deepSearch
    ? spotlight.messages
        .find((m) => m.id === spotlight.deepSearch!.msgId)
        ?.content.find((b) => b.type === "deep_search" || b.type === "product_list")
    : undefined;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right"]}
    >
      <DesktopContainer maxWidth={700}>
        <FlashList
          ref={flashListRef}
          data={spotlight.messages}
          renderItem={({ item }) => (
            <MessageBubble item={item} theme={theme} onOpenArtifact={spotlight.openArtifact} />
          )}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 100, paddingTop: 20 }}
          onContentSizeChange={() =>
            setTimeout(() => flashListRef.current?.scrollToEnd({ animated: true }), 100)
          }
          ListFooterComponent={spotlight.isTyping ? <TypingDots theme={theme} /> : null}
          ListEmptyComponent={
            <EmptyState
              setInput={(t) => {
                spotlight.setInputHeight(undefined);
                spotlight.setInput(t);
              }}
              prompts={suggestPrompts}
            />
          }
        />
      </DesktopContainer>

      <ErrorBanner
        message={spotlight.error || ""}
        visible={!!spotlight.error}
        onDismiss={() => spotlight.setError(null)}
      />
      <Paywall isVisible={spotlight.showPaywall} onClose={() => spotlight.setShowPaywall(false)} />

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

            {spotlight.pendingImage && (
              <Box marginBottom="s" flexDirection="row" alignItems="center">
                <Image
                  source={spotlight.pendingImage}
                  style={{ width: 60, height: 60, borderRadius: 4 }}
                />
                <TouchableOpacity
                  onPress={() => spotlight.setPendingImage(null)}
                  style={{ marginLeft: 8 }}
                >
                  <MaterialIcons name="close" size={20} color={theme.colors.mutedForeground} />
                </TouchableOpacity>
              </Box>
            )}

            <Box marginBottom="s" flexDirection="row" alignItems="center" gap="s">
              <TouchableOpacity
                onPress={() => spotlight.setUseDeepSearch(!spotlight.useDeepSearch)}
                activeOpacity={0.8}
                disabled={spotlight.isTyping}
              >
                <Box
                  flexDirection="row"
                  alignItems="center"
                  gap="xs"
                  backgroundColor={spotlight.useDeepSearch ? "primary" : "muted"}
                  paddingHorizontal="m"
                  paddingVertical="xs"
                  borderRadius="full"
                >
                  <MaterialIcons
                    name="auto-awesome"
                    size={14}
                    color={
                      spotlight.useDeepSearch
                        ? theme.colors.primaryForeground
                        : theme.colors.foreground
                    }
                  />
                  <Text
                    variant="captionBold"
                    color={spotlight.useDeepSearch ? "primaryForeground" : "foreground"}
                    fontSize={11}
                    style={{ textTransform: "uppercase", letterSpacing: 0.5 }}
                  >
                    Deep Search {spotlight.useDeepSearch ? "ON" : "OFF"}{" "}
                    {spotlight.useDeepSearch &&
                      spotlight.remainingDeepSearch !== null &&
                      `(${spotlight.remainingDeepSearch})`}
                  </Text>
                </Box>
              </TouchableOpacity>

              {!spotlight.useDeepSearch && spotlight.remainingChat != null && (
                <Box backgroundColor="accent" px="s" py="xs" borderRadius="s">
                  <Text variant="captionExtraBold" color="primary" fontSize={10}>
                    {spotlight.remainingChat} left
                  </Text>
                </Box>
              )}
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
                    spotlight.setPendingImage(`data:image/jpeg;base64,${result.assets[0].base64}`);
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
                      height: spotlight.inputHeight
                        ? Math.min(spotlight.inputHeight, 120)
                        : undefined,
                      color: theme.colors.foreground,
                    },
                  ]}
                  value={spotlight.input}
                  onChangeText={spotlight.setInput}
                  onContentSizeChange={(e) =>
                    spotlight.setInputHeight(e.nativeEvent.contentSize.height)
                  }
                  placeholder="Message Tokio..."
                  placeholderTextColor={theme.colors.mutedForeground}
                  multiline
                />
                <TouchableOpacity
                  onPressOut={handleSend}
                  disabled={
                    !spotlight.input.trim() && !spotlight.pendingImage && !spotlight.isTyping
                  }
                  style={[
                    styles.sendButton,
                    {
                      backgroundColor:
                        spotlight.input.trim() || spotlight.pendingImage || spotlight.isTyping
                          ? theme.colors.primary
                          : theme.colors.muted,
                    },
                  ]}
                >
                  <MaterialIcons
                    name={spotlight.isTyping ? "stop" : "arrow-upward"}
                    size={20}
                    color={theme.colors.primaryForeground}
                  />
                </TouchableOpacity>
              </Box>
            </Box>
          </Box>
        </DesktopContainer>
      </KeyboardStickyView>

      <SearchSheet
        visible={spotlight.sheetVisible}
        type={renderedActiveBlock?.type ?? "product_list"}
        products={renderedActiveBlock?.products ?? []}
        loading={spotlight.sheetLoading}
        stage={spotlight.sheetStage}
        round={renderedActiveBlock?.type === "deep_search" ? renderedActiveBlock.round : 1}
        onSelectProduct={handleSelectProduct}
        onSelectSkip={spotlight.skip}
        onSelectAttribute={spotlight.selectAttribute}
        onClose={() => spotlight.setSheetVisible(false)}
        theme={theme}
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
