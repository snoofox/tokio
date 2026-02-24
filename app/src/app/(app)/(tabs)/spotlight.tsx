import React, { useState, useRef, useCallback, useEffect } from "react";
import { TextInput, StyleSheet, Alert, Image, TouchableOpacity } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { FlashList, FlashListRef } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, router, useNavigation } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Box, Text } from "@/components/ui/primitives";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Theme } from "@/theme";
import { IMAGE_CDN, BASE_URL } from "@/utils/cfg";
import useSWR from "swr";
import http, { getAuthHeaders } from "@/utils/http";
import { useAuth } from "@/ctx/auth";
import { ErrorHandler, parseApiError } from "@/components/errors";

import { SharedProduct, Product, Message } from "@/types/chat";
import { MessageBubble } from "@/components/spotlight/message-bubble";
import { TypingDots } from "@/components/spotlight/typing-dots";
import { DeepSearchSheet } from "@/components/spotlight/deep-search-sheet";
import ChatSkeleton from "@/components/skeletons/chat-skeleton";
import CatSvg from "@/assets/svg/undraw_cat.svg";
import { ShadowBox } from "@/components/ui/shadow-box";
import EventSource from "react-native-sse";

interface ApiMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  products?: Product[];
  sharedProduct?: SharedProduct;
  images?: string[];
  createdAt: string;
}

export default function Spotlight() {
  const { user, accessToken } = useAuth();
  const theme = useTheme<Theme>();
  const params = useLocalSearchParams();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [messages, setMessages] = useState<Message[]>([]);
  const [sharedProduct, setSharedProduct] = useState<SharedProduct | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [inputHeight, setInputHeight] = useState(24);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isDeepSearch, setIsDeepSearch] = useState(false);
  const [workflowRunId, setWorkflowRunId] = useState<string | null>(null);
  const [deepSearchProducts, setDeepSearchProducts] = useState<Product[]>([]);
  const [showDeepSearchSheet, setShowDeepSearchSheet] = useState(false);
  const [isResuming, setIsResuming] = useState(false);

  const flashListRef = useRef<FlashListRef<Message> | null>(null);
  const productAnimation = useSharedValue(0);
  const abortController = useRef<AbortController | null>(null);

  const shouldFetch = threadId && messages.length === 0 && !isTyping;

  const {
    data: historyData,
    error: historyError,
    isLoading: historyLoading,
    mutate,
  } = useSWR<{
    messages: ApiMessage[];
    title?: string;
    threadId?: string;
  }>(
    shouldFetch ? `/api/chat/history?id=${threadId}` : null,
    (url: string) => http.get(url).then((res) => res.data),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  );

  useEffect(() => {
    navigation.setOptions({ title: threadId ? historyData?.title || "Spotlight" : "Spotlight" });
  }, [historyData, navigation, threadId]);

  useEffect(() => {
    if (!historyData) return;
    const mapped: Message[] = (historyData.messages || []).map((m: ApiMessage) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      products: m.products || [],
      sharedProduct: m.sharedProduct,
      images: m.images || [],
    }));
    setMessages(mapped);
  }, [historyData]);

  useEffect(() => {
    setError(null);
  }, [threadId, params.threadId]);

  useEffect(() => {
    const urlThreadId = params.threadId as string | undefined;

    if (urlThreadId && user?.ID) {
      if (threadId !== urlThreadId && !isTyping) {
        setThreadId(urlThreadId);
        setSharedProduct(null);
        setMessages([]);
      }
    } else if (params.sharedProduct) {
      try {
        const product = JSON.parse(params.sharedProduct as string) as SharedProduct;
        setSharedProduct(product);
        setThreadId(null);
        setMessages([]);
        productAnimation.value = withSpring(1);
      } catch (err) {
        console.error("Failed to parse shared product:", err);
      }
    } else {
      if (!isTyping && (threadId !== null || messages.length > 0 || sharedProduct !== null)) {
        setThreadId(null);
        setSharedProduct(null);
        setMessages([]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.sharedProduct, params.threadId, user?.ID, isTyping]);

  const handleProductSelect = useCallback(
    async (productId: number) => {
      if (!workflowRunId) return;

      setIsResuming(true);

      try {
        const res = await http.post("/api/workflow/resume", {
          runId: workflowRunId,
          stepId: "initial-search",
          resumeData: { selectedProductId: productId },
        });

        if (res.data.status === "success" && res.data.result?.recommendations) {
          setShowDeepSearchSheet(false);
          setDeepSearchProducts([]);
          setWorkflowRunId(null);
          const assistantMsg: Message = {
            id: Date.now().toString(),
            role: "assistant",
            content: "I've found these similar items for you based on your selection:",
            products: res.data.result.recommendations,
          };
          setMessages((prev) => [...prev, assistantMsg]);
        }
      } catch (err) {
        setError(parseApiError(err).message);
      } finally {
        setIsResuming(false);
      }
    },
    [workflowRunId],
  );

  const scrollToBottom = useCallback(() => {
    flashListRef.current?.scrollToEnd({ animated: true });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const handleSend = useCallback(async () => {
    if (!input.trim() && !pendingImage) return;
    if (!user) return;

    if (isDeepSearch) {
      setIsTyping(true);
      const userMsg: Message = { id: Date.now().toString(), role: "user", content: input.trim() };
      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      try {
        const res = await http.post("/api/workflow/start", {
          inputData: { userPrompt: userMsg.content, currency: user.Region, gender: user.Gender },
        });
        if (res.data.status === "suspended") {
          setWorkflowRunId(res.data.runId);
          setDeepSearchProducts(res.data.suspendPayload?.products || []);
          setShowDeepSearchSheet(true);
        }
      } catch (err) {
        setError(parseApiError(err).message);
      } finally {
        setIsTyping(false);
      }
      return;
    }

    let tid = threadId;
    if (!tid) {
      tid = `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
      setThreadId(tid);
      router.replace(`/spotlight?threadId=${tid}`);
    }

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
      images: pendingImage ? [pendingImage] : [],
      sharedProduct: sharedProduct || undefined,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setInputHeight(24);
    setPendingImage(null);
    setIsTyping(true);

    if (sharedProduct) {
      setSharedProduct(null);
      productAnimation.value = withTiming(0, { duration: 200 });
    }

    abortController.current = new AbortController();
    const assistantId = (Date.now() + 1).toString();
    let txt = "";

    setMessages((prev) => [
      ...prev,
      { id: assistantId, role: "assistant", content: "", products: [] },
    ]);

    try {
      const authHeaders = await getAuthHeaders();

      await new Promise<void>((resolve, reject) => {
        const es = new EventSource(`${BASE_URL}/api/chat`, {
          headers: { "Content-Type": "application/json", ...authHeaders },
          method: "POST",
          body: JSON.stringify({
            messages: [{ role: userMsg.role, content: userMsg.content, images: userMsg.images }],
            threadId: tid,
            sharedProduct: userMsg.sharedProduct,
          }),
          pollingInterval: 0,
        });

        let buf = "";

        const parse = (raw: string) => {
          buf += raw;
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            if (!line.trim() || line === "data: [DONE]" || !line.startsWith("data: ")) continue;
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === "text-delta" && data.payload?.text) {
                txt += data.payload.text;
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, content: txt } : m)),
                );
              }

              if (data.type === "tool-result" && data.payload?.result) {
                const toolName = data.payload.toolName || data.payload.args?.toolName;
                if (toolName === "searchTool" && Array.isArray(data.payload.result)) {
                  const toolProds = (data.payload.result as Product[]).filter(
                    (r) => r && typeof r === "object" && "title" in r,
                  );
                  setMessages((prev) =>
                    prev.map((m) => {
                      if (m.id !== assistantId) return m;
                      const seen = new Set(m.products?.map((p) => p.id) || []);
                      return {
                        ...m,
                        products: [
                          ...(m.products || []),
                          ...toolProds.filter((p) => !seen.has(p.id)),
                        ],
                      };
                    }),
                  );
                }
              }
            } catch {
              continue;
            }
          }
        };

        es.addEventListener("message", (e) => {
          if (!e.data) return;
          if (e.data === "[DONE]") {
            es.close();
            resolve();
            return;
          }
          parse(`data: ${e.data}\n`);
        });

        es.addEventListener("error" as any, (e: any) => {
          es.close();
          e?.type === "close" ? resolve() : reject(new Error(e?.message ?? "SSE error"));
        });

        abortController.current!.signal.addEventListener("abort", () => {
          es.close();
          resolve();
        });
      });
    } catch (err: unknown) {
      setError(parseApiError(err).message);
      setMessages((prev) => prev.filter((m) => m.id !== assistantId));
      setInput(userMsg.content);
      if (userMsg.images?.length) setPendingImage(userMsg.images[0]);
      if (userMsg.sharedProduct) {
        setSharedProduct(userMsg.sharedProduct);
        productAnimation.value = withSpring(1);
      }
    } finally {
      setIsTyping(false);
      abortController.current = null;
    }
  }, [input, pendingImage, threadId, sharedProduct, accessToken]);

  const handleStop = useCallback(() => {
    abortController.current?.abort();
    setIsTyping(false);
  }, []);

  const handleRemoveProduct = useCallback(() => {
    productAnimation.value = withTiming(0, { duration: 200 }, (finished) => {
      if (finished) {
        setSharedProduct(null);
        router.replace("/spotlight");
      }
    });
  }, [productAnimation]);

  const animatedProductStyle = useAnimatedStyle(() => ({
    opacity: productAnimation.value,
    transform: [{ translateY: (1 - productAnimation.value) * 20 }],
  }));

  const handleImageUpload = useCallback(async () => {
    if (isTyping) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Please allow access to your photo library.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.8,
      base64: true,
    });
    if (!result.canceled && result.assets[0]?.base64) {
      const asset = result.assets[0];
      const match = /\.(\w+)$/.exec(asset.uri.split("/").pop() || "upload.jpg");
      const type = match ? `image/${match[1]}` : "image/jpeg";
      setPendingImage(`data:${type};base64,${asset.base64}`);
    }
  }, [isTyping]);

  if (historyLoading && !messages.length) return <ChatSkeleton />;
  if (historyError && !messages.length)
    return <ErrorHandler error={historyError} onRetry={() => mutate()} />;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "top"]}
    >
      <FlashList
        ref={flashListRef}
        data={messages}
        renderItem={({ item }) => <MessageBubble item={item} theme={theme} />}
        keyExtractor={(item) => item.id}
        overScrollMode="never"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: 20, paddingTop: 60 }}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={scrollToBottom}
        ListEmptyComponent={
          <Box
            flex={1}
            justifyContent="center"
            alignItems="center"
            paddingHorizontal="xl"
            style={{ minHeight: 400 }}
          >
            <Box alignItems="center" marginBottom="xl">
              <CatSvg width={200} height={200} />
              <Text
                variant="header"
                textAlign="center"
                marginBottom="m"
                color="foreground"
                style={{ marginTop: -20 }}
              >
                Hi! I&apos;m Tokio
              </Text>
              <Text variant="body" textAlign="center" color="mutedForeground" lineHeight={24}>
                Your AI fashion stylist. I can help you discover amazing fashion finds, style
                outfits, and find the perfect pieces for any occasion using natural language or Deep
                Search.
              </Text>
            </Box>
            <Box width="100%" maxWidth={300}>
              <Text variant="caption" color="mutedForeground" textAlign="center" marginBottom="s">
                Try asking me:
              </Text>
              <Box gap="s">
                <TouchableOpacity onPress={() => setInput("Find me casual summer outfits")}>
                  <Box backgroundColor="card" padding="m" borderRadius="l" borderWidth={1}>
                    <Text variant="caption" color="foreground">
                      &ldquo;Find me casual summer outfits&rdquo;
                    </Text>
                  </Box>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setInput("Show me formal wear under ₹3000")}>
                  <Box backgroundColor="card" padding="m" borderRadius="l" borderWidth={1}>
                    <Text variant="caption" color="foreground">
                      &ldquo;Show me formal wear under ₹3000&rdquo;
                    </Text>
                  </Box>
                </TouchableOpacity>
              </Box>
            </Box>
          </Box>
        }
      />

      <ErrorBanner message={error || ""} visible={!!error} onDismiss={() => setError(null)} />
      {isTyping && <TypingDots theme={theme} />}

      <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom + 50 }}>
        <Box
          backgroundColor="background"
          borderTopWidth={1}
          borderTopColor="border"
          paddingHorizontal="m"
          paddingTop="m"
          style={{ paddingBottom: insets.bottom > 0 ? insets.bottom : 12 }}
        >
          {sharedProduct && (
            <Animated.View style={[{ marginBottom: 12 }, animatedProductStyle]}>
              <Box flexDirection="row" alignItems="center" justifyContent="space-between">
                <Box flexDirection="row" alignItems="center" flex={1}>
                  <Box
                    width={4}
                    height={38}
                    backgroundColor="primary"
                    borderRadius="full"
                    marginRight="s"
                  />
                  <Box
                    flexDirection="row"
                    backgroundColor="card"
                    borderRadius="l"
                    padding="s"
                    flex={1}
                    alignItems="center"
                  >
                    {sharedProduct.image && (
                      <Image
                        source={{ uri: `${IMAGE_CDN}${sharedProduct.image}` }}
                        style={{ width: 36, height: 36, borderRadius: 8, marginRight: 10 }}
                        resizeMode="cover"
                      />
                    )}
                    <Box flex={1} justifyContent="center">
                      <Text variant="caption" color="primary" fontWeight="700">
                        Styling this item
                      </Text>
                      <Text variant="caption" numberOfLines={1} color="mutedForeground">
                        {sharedProduct.title}
                      </Text>
                    </Box>
                  </Box>
                </Box>
                <TouchableOpacity onPress={handleRemoveProduct} style={{ marginLeft: 8 }}>
                  <Box
                    width={24}
                    height={24}
                    alignItems="center"
                    justifyContent="center"
                    borderRadius="full"
                    backgroundColor="muted"
                  >
                    <MaterialIcons name="close" size={14} color={theme.colors.mutedForeground} />
                  </Box>
                </TouchableOpacity>
              </Box>
            </Animated.View>
          )}

          {pendingImage && (
            <Box marginBottom="s" flexDirection="row" alignItems="center">
              <Image
                source={{ uri: pendingImage }}
                style={{ width: 60, height: 60, borderRadius: 8 }}
              />
              <TouchableOpacity onPress={() => setPendingImage(null)} style={{ marginLeft: 8 }}>
                <MaterialIcons name="close" size={20} color={theme.colors.mutedForeground} />
              </TouchableOpacity>
            </Box>
          )}

          <Box flexDirection="row" justifyContent="center" marginBottom="s">
            <Box
              flexDirection="row"
              backgroundColor="muted"
              borderRadius="full"
              padding="xs"
              borderWidth={2}
              borderColor="border"
            >
              <TouchableOpacity onPress={() => setIsDeepSearch(false)} activeOpacity={0.7}>
                <Box
                  backgroundColor={!isDeepSearch ? "primary" : "transparent"}
                  paddingHorizontal="m"
                  paddingVertical="xs"
                  borderRadius="full"
                  flexDirection="row"
                  alignItems="center"
                >
                  <MaterialIcons
                    name="chat-bubble-outline"
                    size={14}
                    color={
                      !isDeepSearch ? theme.colors.primaryForeground : theme.colors.mutedForeground
                    }
                  />
                  <Text
                    variant="caption"
                    marginLeft="xs"
                    fontWeight="700"
                    color={!isDeepSearch ? "primaryForeground" : "mutedForeground"}
                  >
                    Chat
                  </Text>
                </Box>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setIsDeepSearch(true)} activeOpacity={0.7}>
                <Box
                  backgroundColor={isDeepSearch ? "primary" : "transparent"}
                  paddingHorizontal="m"
                  paddingVertical="xs"
                  borderRadius="full"
                  flexDirection="row"
                  alignItems="center"
                >
                  <MaterialIcons
                    name="auto-awesome"
                    size={14}
                    color={
                      isDeepSearch ? theme.colors.primaryForeground : theme.colors.mutedForeground
                    }
                  />
                  <Text
                    variant="caption"
                    marginLeft="xs"
                    fontWeight="700"
                    color={isDeepSearch ? "primaryForeground" : "mutedForeground"}
                  >
                    Deep Search
                  </Text>
                </Box>
              </TouchableOpacity>
            </Box>
          </Box>

          <Box flexDirection="row" alignItems="flex-end" gap="s">
            <ShadowBox
              padding="none"
              offset={3}
              borderRadius="l"
              backgroundColor="input"
              borderWidth={3}
            >
              <TouchableOpacity onPress={handleImageUpload} disabled={isTyping} activeOpacity={0.8}>
                <Box width={48} height={48} justifyContent="center" alignItems="center">
                  <MaterialIcons name="add" size={24} color={theme.colors.foreground} />
                </Box>
              </TouchableOpacity>
            </ShadowBox>

            <Box flex={1}>
              <ShadowBox
                padding="none"
                offset={3}
                borderRadius="l"
                backgroundColor="input"
                borderColor={isDeepSearch ? "primary" : "border"}
                shadowColor={isDeepSearch ? "primary" : "shadow"}
                borderWidth={3}
              >
                <Box
                  flexDirection="row"
                  alignItems="flex-end"
                  minHeight={48}
                  paddingHorizontal="xs"
                >
                  <TextInput
                    style={[
                      styles.input,
                      {
                        color: theme.colors.foreground,
                        fontFamily: "Poppins_500Medium",
                        height: Math.max(24, Math.min(inputHeight, 300)),
                        marginTop: 12,
                        marginBottom: 12,
                        paddingLeft: 8,
                      },
                    ]}
                    value={input}
                    onChangeText={setInput}
                    onContentSizeChange={(e) => setInputHeight(e.nativeEvent.contentSize.height)}
                    placeholder={
                      sharedProduct
                        ? "Ask about styling..."
                        : isDeepSearch
                          ? "Search visually..."
                          : "Message Tokio..."
                    }
                    placeholderTextColor={theme.colors.mutedForeground}
                    cursorColor={theme.colors.primary}
                    selectionColor={theme.colors.primary}
                    multiline
                    maxLength={1000}
                    editable={!isTyping}
                  />
                  <TouchableOpacity
                    onPress={isTyping ? handleStop : handleSend}
                    disabled={!isTyping && !input.trim() && !pendingImage}
                    activeOpacity={0.8}
                    style={{ marginBottom: 6, marginRight: 6 }}
                  >
                    <Box
                      backgroundColor={
                        input.trim() || pendingImage || isTyping ? "primary" : "muted"
                      }
                      borderRadius="m"
                      width={36}
                      height={36}
                      justifyContent="center"
                      alignItems="center"
                    >
                      <MaterialIcons
                        name={isTyping ? "stop" : "arrow-upward"}
                        size={20}
                        color={
                          input.trim() || pendingImage || isTyping
                            ? theme.colors.primaryForeground
                            : theme.colors.mutedForeground
                        }
                      />
                    </Box>
                  </TouchableOpacity>
                </Box>
              </ShadowBox>
            </Box>
          </Box>
        </Box>
      </KeyboardStickyView>

      <DeepSearchSheet
        visible={showDeepSearchSheet}
        products={deepSearchProducts}
        isSearching={isResuming}
        onSelect={handleProductSelect}
        onClose={() => {
          setShowDeepSearchSheet(false);
          setDeepSearchProducts([]);
          setWorkflowRunId(null);
        }}
        onRetry={() => {
          setShowDeepSearchSheet(false);
          setDeepSearchProducts([]);
          setWorkflowRunId(null);
        }}
        theme={theme}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  input: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    paddingRight: 8,
    textAlignVertical: "top",
    maxHeight: 200,
    minHeight: 24,
  },
});
