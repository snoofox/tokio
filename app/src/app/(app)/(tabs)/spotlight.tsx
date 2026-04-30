import React, { useState, useRef, useCallback, useEffect, useMemo, memo } from "react";
import { TextInput, StyleSheet, TouchableOpacity } from "react-native";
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
import { BASE_URL } from "@/utils/cfg";
import { useQuery } from "@tanstack/react-query";
import http, { getAuthHeaders } from "@/utils/http";
import { useAuth } from "@/ctx/auth";

import { SharedProduct, Product, Message } from "@/types/chat";
import { MessageBubble } from "@/components/spotlight/message-bubble";
import { TypingDots } from "@/components/spotlight/typing-dots";
import { SearchSheet } from "@/components/spotlight/search-sheet";
import { Paywall } from "@/components/ui/paywall";
import ChatSkeleton from "@/components/skeletons/chat-skeleton";
import CatSvg from "@/assets/svg/undraw_cat.svg";
import EventSource, { ErrorEvent } from "react-native-sse";
import { DesktopContainer } from "@/components/desktop-container";
import { AxiosError } from "axios";

interface DeepSearchState {
  id: string;
  runId: string;
  products: Product[];
  stage: "pick" | "attribute" | "similar";
  round: number; // 1-3
}

interface AbortRef {
  abort: () => void;
}

const getCurrencySymbol = (currency: string) => {
  switch (currency) {
    case "INR":
      return "₹";
    case "USD":
      return "$";
    case "EUR":
      return "€";
    case "GBP":
      return "£";
    case "JPY":
      return "¥";
    default:
      return currency;
  }
};

const EmptyState = memo(
  ({ setInput, currencySymbol }: { setInput: (v: string) => void; currencySymbol: string }) => (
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
        {["Find me casual summer outfits", `Show me formal wear under ${currencySymbol}3000`].map(
          (t) => (
            <TouchableOpacity
              key={t}
              onPress={() => {
                setInput(t);
              }}
            >
              <Box backgroundColor="card" padding="m" borderRadius="l">
                <Text variant="caption">{t}</Text>
              </Box>
            </TouchableOpacity>
          ),
        )}
      </Box>
    </Box>
  ),
);
EmptyState.displayName = "EmptyState";

export default function Spotlight() {
  const { user } = useAuth();
  const theme = useTheme<Theme>();
  const params = useLocalSearchParams<{ threadId?: string; sharedProduct?: string }>();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();

  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [remainingChat, setRemainingChat] = useState<number | null>(null);
  const [remainingDeepSearch, setRemainingDeepSearch] = useState<number | null>(null);

  const [input, setInput] = useState("");
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [useDeepSearch, setUseDeepSearch] = useState(false);
  const [inputHeight, setInputHeight] = useState(48);

  const [deepSearch, setDeepSearch] = useState<DeepSearchState | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(params.threadId || null);

  useEffect(() => {
    setActiveThreadId(params.threadId || null);
  }, [params.threadId]);

  const flashListRef = useRef<FlashListRef<Message>>(null);
  const abortController = useRef<AbortRef | null>(null);
  const sharedProductAnim = useSharedValue(0);

  const sharedProduct = useMemo(() => {
    if (!params.sharedProduct) return null;
    try {
      return JSON.parse(params.sharedProduct) as SharedProduct;
    } catch {
      return null;
    }
  }, [params.sharedProduct]);

  const { data: history, isLoading: loading } = useQuery({
    queryKey: ["chat-history", activeThreadId],
    queryFn: async () => (await http.get(`/api/chat/history?id=${activeThreadId}`)).data,
    enabled: !!activeThreadId && messages.length === 0,
    retry: false,
  });

  useEffect(() => {
    if (history?.messages) setMessages(history.messages);
    if (history?.title) navigation.setOptions({ title: history.title });
  }, [history, navigation]);

  const displayRemainingChat = remainingChat ?? history?.remaining;

  useEffect(() => {
    if (!activeThreadId) {
      setMessages([]);
      setIsTyping(false);
      setError(null);
      setDeepSearch(null);
      setSheetVisible(false);
      setInput("");
      setPendingImage(null);
      navigation.setOptions({ title: "Spotlight" });
      if (abortController.current) {
        abortController.current.abort();
      }
    }
  }, [activeThreadId, navigation]);

  useEffect(() => {
    return () => {
      if (abortController.current) {
        abortController.current.abort();
      }
    };
  }, []);

  useEffect(() => {
    sharedProductAnim.value = withSpring(sharedProduct ? 1 : 0);
  }, [sharedProduct, sharedProductAnim]);

  const animatedSharedProductStyle = useAnimatedStyle(() => ({
    opacity: sharedProductAnim.value,
    transform: [{ translateY: (1 - sharedProductAnim.value) * 10 }],
    marginBottom: sharedProductAnim.value > 0 ? 12 : 0,
  }));

  const scrollToBottom = useCallback(() => {
    setTimeout(() => flashListRef.current?.scrollToEnd({ animated: true }), 100);
  }, []);

  const handleSend = async () => {
    if ((!input.trim() && !pendingImage) || isTyping) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
      images: pendingImage ? [pendingImage] : [],
      sharedProduct: sharedProduct || undefined,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setPendingImage(null);
    setInputHeight(48);

    let currentThreadId = activeThreadId;
    if (!currentThreadId) {
      currentThreadId = `t-${Date.now()}`;
      router.replace(`/spotlight?threadId=${currentThreadId}`);
    }

    if (useDeepSearch) {
      setSheetLoading(true);
      setSheetVisible(true);
      try {
        const res = await http.post("/api/workflow/start", {
          threadId: currentThreadId,
          inputData: { userPrompt: userMsg.content, currency: user?.Region, gender: user?.Gender },
        });
        if (typeof res.data.remaining === "number") setRemainingDeepSearch(res.data.remaining);
        if (
          res.data.status === "suspended" &&
          res.data.suspendPayload?.["discovery"]?.phase === "pick"
        ) {
          const disc = res.data.suspendPayload["discovery"];
          const dsId = `ds-${Date.now()}`;
          const dsThreadId = res.data.threadId;
          setDeepSearch({
            id: dsId,
            runId: res.data.runId,
            products: disc.products ?? [],
            stage: "pick",
            round: disc.round,
          });
          if (dsThreadId && dsThreadId !== currentThreadId) {
            setActiveThreadId(dsThreadId);
            router.replace(`/spotlight?threadId=${dsThreadId}`);
          }
          setMessages((prev) => [
            ...prev,
            {
              id: dsId,
              role: "assistant",
              content: `Round 1 of 3: Here are some products. Pick one you like, or tap Skip.`,
              deepSearchId: dsId,
              products: disc.products ?? [],
            },
          ]);
        } else {
          setError("Failed to start deep search");
          setSheetVisible(false);
        }
      } catch (err: unknown) {
        if (err instanceof AxiosError && err.response?.status === 429) {
          setShowPaywall(true);
        } else {
          setError(
            err instanceof AxiosError
              ? err.response?.data?.error || err.response?.data?.message || err.message
              : err instanceof Error
                ? err.message
                : "An unexpected error occurred.",
          );
        }
        setSheetVisible(false);
      } finally {
        setSheetLoading(false);
      }
      return;
    }

    setIsTyping(true);
    const assistantId = (Date.now() + 1).toString();
    setMessages((prev) => [
      ...prev,
      { id: assistantId, role: "assistant", content: "", products: [] },
    ]);

    try {
      const authHeaders = await getAuthHeaders();
      const es = new EventSource<"remaining">(`${BASE_URL}/api/chat`, {
        headers: { "Content-Type": "application/json", ...authHeaders },
        method: "POST",
        body: JSON.stringify({
          messages: [{ role: "user", content: userMsg.content, images: userMsg.images }],
          threadId: currentThreadId,
          sharedProduct: userMsg.sharedProduct,
        }),
      });

      es.addEventListener("remaining", (e) => {
        if (e.data) setRemainingChat(Number(e.data));
      });

      let content = "";
      es.addEventListener("message", (e) => {
        if (e.data === "[DONE]") {
          es.close();
          setIsTyping(false);
          return;
        }
        if (!e.data) return;
        try {
          const data = JSON.parse(e.data);
          if (data.type === "text-delta") {
            content += data.payload.text;
            setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, content } : m)));
          } else if (data.type === "tool-result" && data.payload?.toolName === "searchTool") {
            const products = data.payload.result || [];
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, products: [...(m.products || []), ...products] } : m,
              ),
            );
          }
        } catch (err) {
          console.error("Failed to parse message data:", err);
        }
      });

      es.addEventListener("error", (e) => {
        es.close();
        setIsTyping(false);

        if (content === "") {
          setMessages((prev) => prev.filter((m) => m.id !== assistantId));

          const err = e as ErrorEvent;
          const status = err.xhrStatus;
          if (status === 429) {
            setShowPaywall(true);
          } else if (status === 401) {
            setError("Session expired. Please log in again.");
          } else {
            setError("Connection failed. Please check your internet and try again.");
          }
        }
      });
      abortController.current = { abort: () => es.close() };
    } catch (err) {
      setError(
        err instanceof AxiosError
          ? err.response?.data?.error || err.response?.data?.message || err.message
          : err instanceof Error
            ? err.message
            : "An unexpected error occurred.",
      );
      setIsTyping(false);
    }
  };

  const applyDiscoverySuspend = (payload: {
    phase: string;
    round: number;
    products?: Product[];
    pendingProductId?: string;
  }) => {
    if (payload.phase === "attribute") {
      setDeepSearch((prev) =>
        prev ? { ...prev, stage: "attribute", round: payload.round } : null,
      );
    } else {
      setDeepSearch((prev) =>
        prev
          ? { ...prev, stage: "pick", products: payload.products ?? [], round: payload.round }
          : null,
      );
    }
  };

  const handleDeepSearchSelectProduct = async (productId: number) => {
    if (!deepSearch) return;

    if (deepSearch.stage === "similar") {
      router.push(`/product/${productId}`);
      return;
    }

    setSheetLoading(true);
    try {
      const res = await http.post("/api/workflow/resume", {
        runId: deepSearch.runId,
        threadId: activeThreadId || "",
        resumeData: { action: "select", productId: String(productId) },
      });
      const disc = res.data.suspendPayload?.["discovery"];

      if (res.data.status === "suspended" && disc) {
        applyDiscoverySuspend(disc);
        if (disc.phase === "attribute") {
          setMessages((prev) =>
            prev.map((m) =>
              m.deepSearchId === deepSearch.id
                ? {
                    ...m,
                    content: "What do you like about this product?",
                  }
                : m,
            ),
          );
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.deepSearchId === deepSearch.id
                ? {
                    ...m,
                    content: `Round ${disc.round} of 3: Here are some new options. Pick one or tap Skip.`,
                    products: disc.products,
                  }
                : m,
            ),
          );
        }
      } else if (res.data.status === "success") {
        const recommendations = res.data.result?.recommendations ?? [];
        setDeepSearch((prev) =>
          prev ? { ...prev, products: recommendations, stage: "similar" } : null,
        );
        setMessages((prev) =>
          prev.map((m) =>
            m.deepSearchId === deepSearch.id
              ? {
                  ...m,
                  content: `I found ${recommendations.length} similar items for you:`,
                  products: recommendations,
                }
              : m,
          ),
        );
        setSheetVisible(false);
      } else {
        setError("Workflow ended unexpectedly.");
        setSheetVisible(false);
      }
    } catch (err) {
      setError(
        err instanceof AxiosError
          ? err.response?.data?.error || err.response?.data?.message || err.message
          : err instanceof Error
            ? err.message
            : "An unexpected error occurred.",
      );
    } finally {
      setSheetLoading(false);
    }
  };

  const handleDeepSearchSkip = async () => {
    if (!deepSearch) return;

    setSheetLoading(true);
    try {
      const res = await http.post("/api/workflow/resume", {
        runId: deepSearch.runId,
        threadId: activeThreadId || "",
        resumeData: { action: "skip" },
      });
      const disc = res.data.suspendPayload?.["discovery"];

      if (res.data.status === "suspended" && disc) {
        applyDiscoverySuspend(disc);
        if (disc.phase === "pick") {
          setMessages((prev) =>
            prev.map((m) =>
              m.deepSearchId === deepSearch.id
                ? {
                    ...m,
                    content: `Round ${disc.round} of 3: Here are some new options. Pick one or tap Skip.`,
                    products: disc.products,
                  }
                : m,
            ),
          );
        }
      } else if (res.data.status === "success") {
        const recommendations = res.data.result?.recommendations ?? [];
        setDeepSearch((prev) =>
          prev ? { ...prev, products: recommendations, stage: "similar" } : null,
        );
        setMessages((prev) =>
          prev.map((m) =>
            m.deepSearchId === deepSearch.id
              ? {
                  ...m,
                  content: `I found ${recommendations.length} similar items for you:`,
                  products: recommendations,
                }
              : m,
          ),
        );
        setSheetVisible(false);
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.deepSearchId === deepSearch.id
              ? {
                  ...m,
                  content: "Sorry, I couldn't find the perfect match this time.",
                }
              : m,
          ),
        );
        setSheetVisible(false);
      }
    } catch (err) {
      setError(
        err instanceof AxiosError
          ? err.response?.data?.error || err.response?.data?.message || err.message
          : err instanceof Error
            ? err.message
            : "An unexpected error occurred.",
      );
    } finally {
      setSheetLoading(false);
    }
  };

  const handleDeepSearchAttribute = async (attr: string) => {
    if (!deepSearch) return;

    setSheetLoading(true);
    try {
      const res = await http.post("/api/workflow/resume", {
        runId: deepSearch.runId,
        threadId: activeThreadId || "",
        resumeData: { action: "attribute", attribute: attr },
      });
      const disc = res.data.suspendPayload?.["discovery"];

      if (res.data.status === "suspended" && disc) {
        applyDiscoverySuspend(disc);
        if (disc.phase === "pick") {
          setMessages((prev) =>
            prev.map((m) =>
              m.deepSearchId === deepSearch.id
                ? {
                    ...m,
                    content: `Round ${disc.round} of 3: Here are some new options. Pick one or tap Skip.`,
                    products: disc.products,
                  }
                : m,
            ),
          );
        }
      } else if (res.data.status === "success") {
        const recommendations = res.data.result?.recommendations ?? [];
        setDeepSearch((prev) =>
          prev ? { ...prev, products: recommendations, stage: "similar" } : null,
        );
        setMessages((prev) =>
          prev.map((m) =>
            m.deepSearchId === deepSearch.id
              ? {
                  ...m,
                  content: `I found ${recommendations.length} similar items for you:`,
                  products: recommendations,
                }
              : m,
          ),
        );
        setSheetVisible(false);
      } else {
        setError("Failed to get recommendations");
      }
    } catch (err) {
      setError(
        err instanceof AxiosError
          ? err.response?.data?.error || err.response?.data?.message || err.message
          : err instanceof Error
            ? err.message
            : "An unexpected error occurred.",
      );
    } finally {
      setSheetLoading(false);
    }
  };

  const handleOpenArtifact = (id: string) => {
    if (deepSearch?.id === id) {
      setSheetVisible(true);
      return;
    }

    const msg = messages.find((m) => m.id === id || m.deepSearchId === id);
    if (msg?.products?.length) {
      setDeepSearch({
        id: id,
        runId: id,
        products: msg.products,
        stage: "similar",
        round: 3,
      });
      setSheetVisible(true);
    }
  };

  if (loading && !messages.length) return <ChatSkeleton />;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "left", "right"]}
    >
      <DesktopContainer maxWidth={700}>
        <FlashList
          ref={flashListRef}
          data={messages}
          renderItem={({ item }) => (
            <MessageBubble item={item} theme={theme} onOpenArtifact={handleOpenArtifact} />
          )}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 100, paddingTop: 20 }}
          onContentSizeChange={scrollToBottom}
          ListFooterComponent={isTyping ? <TypingDots theme={theme} /> : null}
          ListEmptyComponent={
            <EmptyState
              setInput={setInput}
              currencySymbol={getCurrencySymbol(user?.Region || "INR")}
            />
          }
        />
      </DesktopContainer>

      <ErrorBanner message={error || ""} visible={!!error} onDismiss={() => setError(null)} />

      <Paywall isVisible={showPaywall} onClose={() => setShowPaywall(false)} />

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

            {pendingImage && (
              <Box marginBottom="s" flexDirection="row" alignItems="center">
                <Image source={pendingImage} style={{ width: 60, height: 60, borderRadius: 4 }} />
                <TouchableOpacity onPress={() => setPendingImage(null)} style={{ marginLeft: 8 }}>
                  <MaterialIcons name="close" size={20} color={theme.colors.mutedForeground} />
                </TouchableOpacity>
              </Box>
            )}

            <Box marginBottom="s" flexDirection="row" alignItems="center" gap="s">
              <TouchableOpacity
                onPress={() => setUseDeepSearch(!useDeepSearch)}
                activeOpacity={0.8}
                disabled={isTyping}
              >
                <Box
                  flexDirection="row"
                  alignItems="center"
                  gap="xs"
                  backgroundColor={useDeepSearch ? "primary" : "muted"}
                  paddingHorizontal="m"
                  paddingVertical="xs"
                  borderRadius="full"
                >
                  <MaterialIcons
                    name="auto-awesome"
                    size={14}
                    color={useDeepSearch ? theme.colors.primaryForeground : theme.colors.foreground}
                  />
                  <Text
                    variant="captionBold"
                    color={useDeepSearch ? "primaryForeground" : "foreground"}
                    fontSize={11}
                    style={{ textTransform: "uppercase", letterSpacing: 0.5 }}
                  >
                    Deep Search {useDeepSearch ? "ON" : "OFF"}{" "}
                    {useDeepSearch && remainingDeepSearch !== null && `(${remainingDeepSearch})`}
                  </Text>
                </Box>
              </TouchableOpacity>

              {!useDeepSearch && displayRemainingChat != null && (
                <Box backgroundColor="accent" px="s" py="xs" borderRadius="s">
                  <Text variant="captionExtraBold" color="primary" fontSize={10}>
                    {displayRemainingChat} left
                  </Text>
                </Box>
              )}
            </Box>

            <Box flexDirection="row" alignItems="flex-end" gap="s">
              <TouchableOpacity
                onPress={async () => {
                  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
                  if (status !== "granted") return;
                  const result = await ImagePicker.launchImageLibraryAsync({
                    mediaTypes: ["images"],
                    quality: 0.7,
                    base64: true,
                  });
                  if (!result.canceled && result.assets[0]?.base64)
                    setPendingImage(`data:image/jpeg;base64,${result.assets[0].base64}`);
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
                    { height: Math.min(inputHeight, 120), color: theme.colors.foreground },
                  ]}
                  value={input}
                  onChangeText={setInput}
                  onContentSizeChange={(e) => setInputHeight(e.nativeEvent.contentSize.height)}
                  placeholder="Message Tokio..."
                  placeholderTextColor={theme.colors.mutedForeground}
                  multiline
                />
                <TouchableOpacity
                  onPress={handleSend}
                  disabled={!input.trim() && !pendingImage}
                  style={[
                    styles.sendButton,
                    {
                      backgroundColor:
                        input.trim() || pendingImage ? theme.colors.primary : theme.colors.muted,
                    },
                  ]}
                >
                  <MaterialIcons
                    name={isTyping ? "stop" : "arrow-upward"}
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
        visible={sheetVisible}
        products={deepSearch?.products || []}
        loading={sheetLoading}
        stage={
          deepSearch?.stage === "similar"
            ? "similar"
            : deepSearch?.stage === "attribute"
              ? "attribute"
              : "initial"
        }
        round={deepSearch?.round ?? 1}
        onSelectProduct={handleDeepSearchSelectProduct}
        onSelectSkip={handleDeepSearchSkip}
        onSelectAttribute={handleDeepSearchAttribute}
        onClose={() => setSheetVisible(false)}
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
  },
});
