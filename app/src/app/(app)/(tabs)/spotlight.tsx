import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  TextInput,
  StyleSheet,
  Animated,
  Alert,
  Image,
  TouchableOpacity,
} from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, router, useNavigation } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Box, Text } from "@/components/ui/primitives";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Theme } from "@/theme";
import { IMAGE_CDN, BASE_URL } from "@/utils/cfg";
import useSWR from "swr";
import http from "@/utils/http";
import { useAuth } from "@/ctx/auth";

import { SharedProduct, Product, Message } from "@/types/chat";
import { MessageBubble } from "@/components/spotlight/MessageBubble";
import { TypingDots } from "@/components/spotlight/TypingDots";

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
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const navigation = useNavigation();

  const [messages, setMessages] = useState<Message[]>([]);
  const [sharedProduct, setSharedProduct] = useState<SharedProduct | null>(
    null,
  );
  const [threadId, setThreadId] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [inputHeight, setInputHeight] = useState(24);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const flashListRef = useRef<any>(null);
  const productAnimation = useRef(new Animated.Value(0)).current;
  const abortController = useRef<AbortController | null>(null);

  const generateThreadId = () => {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  };

  const shouldFetch = threadId && messages.length === 0 && !isTyping;

  const { data: historyData, error: historyError } = useSWR<{
    messages: ApiMessage[];
    title?: string;
    threadId?: string;
  }>(
    shouldFetch ? `/api/chat/history?id=${threadId}` : null,
    (url: string) => http.get(url).then((res) => res.data),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    }
  );

  const isLoadingHistory = shouldFetch && !historyData && !historyError;

  useEffect(() => {
    if (historyError) {
      setError("Failed to load conversation history. Please try refreshing.");
    }
  }, [historyError]);

  useEffect(() => {
    if (threadId) {
      navigation.setOptions({
        title: historyData?.title || "Spotlight",
      });
    } else {
      navigation.setOptions({
        title: "Spotlight",
      });
    }
  }, [historyData, navigation, threadId]);

  useEffect(() => {
    if (historyData) {
      const msgs = historyData.messages || [];
      const mapped: Message[] = msgs.map((m: ApiMessage) => {
        return {
          id: m.id,
          role: m.role,
          content: m.content,
          products: m.products || [],
          sharedProduct: m.sharedProduct,
          images: m.images || [],
        };
      });
      setMessages(mapped);
    }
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
        const product = JSON.parse(
          params.sharedProduct as string,
        ) as SharedProduct;
        setSharedProduct(product);
        setThreadId(null);
        setMessages([]);
        Animated.spring(productAnimation, {
          toValue: 1,
          useNativeDriver: true,
          tension: 100,
          friction: 8,
        }).start();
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
  }, [params.sharedProduct, params.threadId, user?.ID, isTyping]);

  const scrollToBottom = useCallback(() => {
    flashListRef.current?.scrollToEnd({ animated: true });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const handleSend = useCallback(async () => {
    if (!input.trim() && !pendingImage) return;

    let currentThreadId = threadId;
    if (!currentThreadId) {
      currentThreadId = generateThreadId();
      setThreadId(currentThreadId);
      router.replace(`/spotlight?threadId=${currentThreadId}`);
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
    setPendingImage(null);
    setIsTyping(true);

    if (sharedProduct) {
      setSharedProduct(null);
      Animated.timing(productAnimation, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }

    abortController.current = new AbortController();

    const assistantId = (Date.now() + 1).toString();
    let txt = "";

    setMessages((prev) => [
      ...prev,
      {
        id: assistantId,
        role: "assistant",
        content: "",
        products: [],
      },
    ]);

    try {
      const res = await fetch(`${BASE_URL}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          messages: [userMsg].map((m) => ({
            role: m.role,
            content: m.content,
            images: m.images,
          })),
          threadId: currentThreadId,
          sharedProduct: userMsg.sharedProduct,
        }),
        signal: abortController.current.signal,
      });

      if (!res.ok || !res.body) throw new Error("Stream failed");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim() || line === "data: [DONE]") continue;
          if (!line.startsWith("data: ")) continue;

          try {
            const data = JSON.parse(line.slice(6));

            if (data.type === "text-delta" && data.payload?.text) {
              txt += data.payload.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: txt } : m,
                ),
              );
            }

            if (data.type === "tool-result" && data.payload?.result) {
              const toolName =
                data.payload.toolName || data.payload.args?.toolName;

              if (
                toolName === "searchTool"
              ) {
                const result = data.payload.result;
                if (Array.isArray(result)) {
                  const toolProds = result.filter(
                    (r: any) => r && typeof r === "object" && "title" in r,
                  );
                  
                  setMessages((prev) =>
                    prev.map((m) => {
                      if (m.id === assistantId) {
                        const existingIds = new Set(m.products?.map(p => p.id) || []);
                        const uniqueNewProds = toolProds.filter(p => !existingIds.has(p.id));
                        return { 
                          ...m, 
                          products: [...(m.products || []), ...uniqueNewProds] 
                        };
                      }
                      return m;
                    }),
                  );
                }
              }
            }
          } catch (e) {
            continue;
          }
        }
      }
    } catch (err: any) {
      if (err.name === "AbortError") return;
      setError(err?.message || "Failed to send message");
      setMessages((prev) => prev.filter((m) => m.id !== assistantId));
      setInput(userMsg.content);
      if (userMsg.images?.length) setPendingImage(userMsg.images[0]);
      if (userMsg.sharedProduct) {
        setSharedProduct(userMsg.sharedProduct);
        Animated.spring(productAnimation, {
          toValue: 1,
          useNativeDriver: true,
          tension: 100,
          friction: 8,
        }).start();
      }
    } finally {
      setIsTyping(false);
      abortController.current = null;
    }
  }, [
    input,
    pendingImage,
    messages,
    threadId,
    sharedProduct,
    user?.ID,
    accessToken,
    productAnimation,
  ]);

  const handleStop = useCallback(() => {
    if (abortController.current) {
      abortController.current.abort();
      setIsTyping(false);
    }
  }, []);

  const handleRemoveProduct = useCallback(() => {
    Animated.timing(productAnimation, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      setSharedProduct(null);
      router.replace("/spotlight");
    });
  }, [productAnimation]);

  const handleImageUpload = useCallback(async () => {
    if (isTyping) return;

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permission needed",
        "Please allow access to your photo library.",
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];

      const formData = new FormData();
      const filename = asset.uri.split("/").pop() || "upload.jpg";
      const match = /\.(\w+)$/.exec(filename);
      const type = match ? `image/${match[1]}` : `image`;
      formData.append("image", {
        uri: asset.uri,
        name: filename,
        type,
      } as any);

      try {
        const res = await http.post("/auth/upload", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        if (res.data?.path) {
          setPendingImage(res.data.path);
        }
      } catch (e) {
        setError("Failed to upload image. Please try again.");
      }
    }
  }, [isTyping]);

  return (
    <Box flex={1} backgroundColor="background">
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <FlashList
          ref={flashListRef}
          data={messages}
          renderItem={({ item }) => <MessageBubble item={item} theme={theme} />}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            paddingBottom: 20,
            paddingTop: 60,
          }}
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
                <Image
                  source={require("@/assets/svg/undraw_cat.svg")}
                  style={{
                    width: 200,
                    height: 200,
                  }}
                  resizeMode="contain"
                />
                <Text
                  variant="header"
                  textAlign="center"
                  marginBottom="m"
                  color="foreground"
                  style={{ marginTop: -20 }}
                >
                  Hi! I'm Tokio
                </Text>
                <Text
                  variant="body"
                  textAlign="center"
                  color="mutedForeground"
                  lineHeight={24}
                >
                  Your AI fashion stylist. I can help you discover amazing
                  fashion finds, style outfits, and find the perfect pieces for
                  any occasion.
                </Text>
              </Box>

              <Box width="100%" maxWidth={300}>
                <Text
                  variant="caption"
                  color="mutedForeground"
                  textAlign="center"
                  marginBottom="s"
                >
                  Try asking me:
                </Text>
                <Box gap="s">
                  <TouchableOpacity
                    onPress={() => setInput("Find me casual summer outfits")}
                  >
                    <Box
                      backgroundColor="card"
                      padding="m"
                      borderRadius="l"
                      borderWidth={1}
                      borderColor="border"
                    >
                      <Text variant="caption" color="foreground">
                        "Find me casual summer outfits"
                      </Text>
                    </Box>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setInput("Show me formal wear under ₹3000")}
                  >
                    <Box
                      backgroundColor="card"
                      padding="m"
                      borderRadius="l"
                      borderWidth={1}
                      borderColor="border"
                    >
                      <Text variant="caption" color="foreground">
                        "Show me formal wear under ₹3000"
                      </Text>
                    </Box>
                  </TouchableOpacity>
                </Box>
              </Box>
            </Box>
          }
        />

        <ErrorBanner
          message={error || ""}
          visible={!!error}
          onDismiss={() => setError(null)}
        />

        {isTyping && <TypingDots theme={theme} />}

        <Box
          backgroundColor="background"
          borderTopWidth={1}
          borderTopColor="border"
          paddingHorizontal="m"
          paddingTop="m"
          style={{ paddingBottom: Math.max(insets.bottom, 12) }}
        >
          {sharedProduct && (
            <Animated.View
              style={{
                marginBottom: 12,
                opacity: productAnimation,
                transform: [
                  {
                    translateY: productAnimation.interpolate({
                      inputRange: [0, 1],
                      outputRange: [20, 0],
                    }),
                  },
                ],
              }}
            >
              <Box
                flexDirection="row"
                alignItems="center"
                justifyContent="space-between"
              >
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
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 8,
                          marginRight: 10,
                        }}
                        resizeMode="cover"
                      />
                    )}
                    <Box flex={1} justifyContent="center">
                      <Text variant="caption" color="primary" fontWeight="700">
                        Styling this item
                      </Text>
                      <Text
                        variant="caption"
                        numberOfLines={1}
                        color="mutedForeground"
                      >
                        {sharedProduct.title}
                      </Text>
                    </Box>
                  </Box>
                </Box>

                <TouchableOpacity
                  onPress={handleRemoveProduct}
                  style={{ marginLeft: 8 }}
                >
                  <Box
                    width={24}
                    height={24}
                    alignItems="center"
                    justifyContent="center"
                    borderRadius="full"
                    backgroundColor="muted"
                  >
                    <MaterialIcons
                      name="close"
                      size={14}
                      color={theme.colors.mutedForeground}
                    />
                  </Box>
                </TouchableOpacity>
              </Box>
            </Animated.View>
          )}

          {pendingImage && (
            <Box marginBottom="s" flexDirection="row" alignItems="center">
              <Image
                source={{
                  uri: pendingImage.startsWith("http")
                    ? pendingImage
                    : pendingImage,
                }}
                style={{ width: 60, height: 60, borderRadius: 8 }}
              />
              <TouchableOpacity
                onPress={() => setPendingImage(null)}
                style={{ marginLeft: 8 }}
              >
                <MaterialIcons
                  name="close"
                  size={20}
                  color={theme.colors.mutedForeground}
                />
              </TouchableOpacity>
            </Box>
          )}

          <Box flexDirection="row" alignItems="center" gap="s">
            <TouchableOpacity onPress={handleImageUpload} disabled={isTyping}>
              <Box
                width={48}
                height={48}
                borderRadius="m"
                borderWidth={1.5}
                borderColor="border"
                justifyContent="center"
                alignItems="center"
                backgroundColor="input"
              >
                <MaterialIcons
                  name="add"
                  size={24}
                  color={theme.colors.foreground}
                />
              </Box>
            </TouchableOpacity>

            <Box
              flex={1}
              flexDirection="row"
              alignItems="center"
              backgroundColor="input"
              borderRadius="l"
              borderWidth={1.5}
              borderColor="border"
              paddingHorizontal="m"
              minHeight={50}
            >
              <TextInput
                style={[
                  styles.input,
                  {
                    color: theme.colors.foreground,
                    height: Math.max(24, Math.min(inputHeight, 100)),
                  },
                ]}
                value={input}
                onChangeText={setInput}
                onContentSizeChange={(e) =>
                  setInputHeight(e.nativeEvent.contentSize.height)
                }
                placeholder={
                  sharedProduct ? "Ask about styling..." : "Message Tokio..."
                }
                placeholderTextColor={theme.colors.mutedForeground}
                multiline
                maxLength={1000}
                editable={!isTyping}
              />

              <TouchableOpacity
                onPress={isTyping ? handleStop : handleSend}
                disabled={!isTyping && !input.trim() && !pendingImage}
              >
                <Box
                  backgroundColor={
                    input.trim() || pendingImage || isTyping
                      ? "primary"
                      : "muted"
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
          </Box>
        </Box>
      </KeyboardAvoidingView>
    </Box>
  );
}

const styles = StyleSheet.create({
  input: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    paddingRight: 8,
    textAlignVertical: "center",
    maxHeight: 100,
  },
});
