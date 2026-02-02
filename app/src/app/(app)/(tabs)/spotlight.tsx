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
  ID: number;
  Role: "user" | "assistant" | "system";
  Content: string;
  Images?: string | string[] | null;
  Products?: string | Product[] | null;
  SharedProduct?: {
    ID: number;
    Title: string;
    Price: number;
    Currency: string;
    Category?: string;
    Images?: string[];
    Fabric?: string;
  } | null;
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
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [inputHeight, setInputHeight] = useState(24);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const flashListRef = useRef<any>(null);
  const productAnimation = useRef(new Animated.Value(0)).current;
  const abortController = useRef<AbortController | null>(null);

  const { data: historyData, error: historyError } = useSWR<{
    messages: ApiMessage[];
    title?: string;
  }>(
    conversationId ? `/api/chat/history?id=${conversationId}` : null,
    (url: string) => http.get(url).then((res) => res.data),
  );

  useEffect(() => {
    if (historyError) {
      setError("Failed to load conversation history. Please try refreshing.");
    }
  }, [historyError]);

  useEffect(() => {
    if (conversationId) {
      navigation.setOptions({
        title: historyData?.title || "Spotlight",
      });
    } else {
      navigation.setOptions({
        title: "Spotlight",
      });
    }
  }, [historyData, navigation, conversationId]);

  useEffect(() => {
    if (historyData) {
      const msgs = historyData.messages || [];
      const mapped: Message[] = msgs.map((m: ApiMessage) => {
        const parseJson = <T,>(val: string | T[] | null | undefined): T[] => {
          if (!val) return [];
          if (typeof val === "string") {
            try {
              return JSON.parse(val);
            } catch (e) {
              return [];
            }
          }
          return val as T[];
        };

        // Parse shared product if it exists
        let sharedProduct: SharedProduct | undefined;
        if (m.SharedProduct) {
          sharedProduct = {
            id: m.SharedProduct.ID,
            title: m.SharedProduct.Title,
            price: `${m.SharedProduct.Currency} ${m.SharedProduct.Price}`,
            category: m.SharedProduct.Category || '',
            image: m.SharedProduct.Images?.[0],
            fabric: m.SharedProduct.Fabric,
          };
        }

        return {
          id: m.ID.toString(),
          role: m.Role,
          content: m.Content,
          images: parseJson<string>(m.Images),
          products: parseJson<Product>(m.Products),
          sharedProduct,
        };
      });
      setMessages(mapped);
    }
  }, [historyData]);

  useEffect(() => {
    setError(null);
  }, [conversationId, params.conversationId]);

  useEffect(() => {
    if (params.conversationId && user?.ID) {
      const id = parseInt(params.conversationId as string, 10);
      if (!isNaN(id)) {
        setConversationId(id);
        setSharedProduct(null);
      }
    } else if (params.sharedProduct) {
      try {
        const product = JSON.parse(
          params.sharedProduct as string,
        ) as SharedProduct;
        setSharedProduct(product);
        setConversationId(null);
        Animated.spring(productAnimation, {
          toValue: 1,
          useNativeDriver: true,
          tension: 100,
          friction: 8,
        }).start();

        setMessages([
          {
            id: "init-1",
            role: "assistant",
            content: `Hi! I see you've shared "${product.title}". How can I help you style this?`,
          },
        ]);
      } catch (err) {
        console.error("Failed to parse shared product:", err);
      }
    } else if (messages.length === 0 && !params.conversationId) {
      setMessages([
        {
          id: "init-0",
          role: "assistant",
          content:
            "Hi! I'm Tokio, your AI stylist. I'm here to help you discover amazing fashion finds. What style are you going for today?",
        },
      ]);
    }
  }, [params.sharedProduct, params.conversationId, user?.ID]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      flashListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const handleSend = useCallback(async () => {
    if (!input.trim() && !pendingImage) return;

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

    // Clear shared product from UI after sending message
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
    let prods: Product[] = [];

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
          messages: [...messages, userMsg].map((m) => ({
            role: m.role,
            content: m.content,
          })),
          conversationId,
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

            // Handle text-delta events from your backend
            if (data.type === "text-delta" && data.payload?.text) {
              txt += data.payload.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: txt } : m,
                ),
              );
            }

            // Handle tool results with products
            if (data.type === "tool-result" && data.payload?.result) {
              const res = data.payload.result;
              if (Array.isArray(res)) {
                prods = res.filter(
                  (r: any) => r && typeof r === "object" && "title" in r,
                );
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId ? { ...m, products: prods } : m,
                  ),
                );
              }
            }

            // Handle conversation ID from finish event
            if (data.type === "finish" && data.payload?.conversationId) {
              setConversationId(data.payload.conversationId);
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
      // Restore shared product if there was an error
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
  }, [input, pendingImage, messages, conversationId, sharedProduct, user?.ID, accessToken, productAnimation]);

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
