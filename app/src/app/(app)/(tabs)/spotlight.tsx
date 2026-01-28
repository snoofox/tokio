import React, { useState, useRef, useCallback, useEffect, memo } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  TextInput,
  StyleSheet,
  Animated,
  Easing,
  Alert,
  Image,
  TouchableOpacity,
  ViewStyle,
  ScrollView,
  Pressable,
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
import { IMAGE_CDN } from "@/utils/cfg";
import useSWR from "swr";
import http from "@/utils/http";
import { useAuth } from "@/ctx/auth";

interface SharedProduct {
  id: number;
  title: string;
  price: string;
  category: string;
  image?: string;
  fabric?: string;
  details?: Record<string, any>;
}

interface Product {
  id: number;
  url: string;
  title: string;
  brand: string;
  price: number;
  currency: string;
  color?: string;
  fabric?: string;
  fit?: string;
  images?: string;
}

interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  images?: string[];
  products?: Product[];
}

const TypingDots = memo(({ theme }: { theme: Theme }) => {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );

    const a1 = anim(dot1, 0);
    const a2 = anim(dot2, 200);
    const a3 = anim(dot3, 400);

    a1.start();
    a2.start();
    a3.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [dot1, dot2, dot3]);

  return (
    <Box marginVertical="s" paddingHorizontal="m">
      <Box
        backgroundColor="card"
        borderRadius="xl"
        borderBottomLeftRadius="s"
        paddingHorizontal="m"
        paddingVertical="s"
        alignSelf="flex-start"
        flexDirection="row"
        alignItems="center"
        gap="xs"
      >
        {[dot1, dot2, dot3].map((dot, i) => (
          <Animated.View
            key={i}
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: theme.colors.mutedForeground,
              opacity: dot,
            }}
          />
        ))}
      </Box>
    </Box>
  );
});

const ProductCarousel = memo(
  ({ products, theme }: { products: Product[]; theme: Theme }) => {
    if (!products.length) return null;

    return (
      <Box marginBottom="m">
        <Text variant="caption" color="mutedForeground" marginBottom="s">
          {products.length} {products.length === 1 ? "result" : "results"} found
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 12 }}
        >
          {products.map((p) => {
            const img = p.images ? JSON.parse(p.images)[0] : null;
            return (
              <Pressable key={p.id}>
                <Box
                  width={160}
                  backgroundColor="background"
                  borderRadius="l"
                  borderWidth={1}
                  borderColor="border"
                  overflow="hidden"
                >
                  {img && (
                    <Image
                      source={{ uri: img }}
                      style={{ width: 160, height: 200 }}
                      resizeMode="cover"
                    />
                  )}
                  <Box padding="s" gap="xs">
                    <Text
                      variant="caption"
                      fontWeight="700"
                      numberOfLines={2}
                      lineHeight={16}
                    >
                      {p.title}
                    </Text>
                    <Text
                      variant="caption"
                      color="mutedForeground"
                      fontSize={11}
                    >
                      {p.brand}
                    </Text>
                    <Box
                      flexDirection="row"
                      justifyContent="space-between"
                      alignItems="center"
                    >
                      <Text variant="caption" color="primary" fontWeight="700">
                        ₹{p.price}
                      </Text>
                      {p.fit && (
                        <Box
                          backgroundColor="muted"
                          paddingHorizontal="xs"
                          paddingVertical="xs"
                          borderRadius="s"
                        >
                          <Text
                            variant="caption"
                            color="mutedForeground"
                            fontSize={10}
                          >
                            {p.fit}
                          </Text>
                        </Box>
                      )}
                    </Box>
                  </Box>
                </Box>
              </Pressable>
            );
          })}
        </ScrollView>
      </Box>
    );
  },
);

const MessageBubble = memo(
  ({ item, theme }: { item: Message; theme: Theme }) => {
    const isUser = item.role === "user";
    const bubbleStyle: ViewStyle = {
      borderBottomRightRadius: isUser ? 4 : 20,
      borderBottomLeftRadius: isUser ? 20 : 4,
    };

    return (
      <Box
        marginVertical="s"
        alignItems={isUser ? "flex-end" : "flex-start"}
        paddingHorizontal="m"
      >
        <Box
          maxWidth="80%"
          backgroundColor={isUser ? "primary" : "card"}
          borderRadius="xl"
          padding="m"
          style={bubbleStyle}
        >
          {item.images?.map((img, idx) => (
            <Image
              key={`${item.id}-${idx}`}
              source={{
                uri: img.startsWith("http") ? img : `${IMAGE_CDN}${img}`,
              }}
              style={{
                width: 200,
                height: 200,
                borderRadius: 8,
                marginBottom: 8,
              }}
              resizeMode="cover"
            />
          ))}

          {!isUser && item.products && item.products.length > 0 && (
            <ProductCarousel products={item.products} theme={theme} />
          )}

          {item.content && (
            <Text
              variant="body"
              color={isUser ? "primaryForeground" : "foreground"}
              lineHeight={22}
            >
              {item.content}
            </Text>
          )}
        </Box>
      </Box>
    );
  },
);

export default function Spotlight() {
  const { user } = useAuth();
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

  const { data: historyData, error: historyError } = useSWR(
    conversationId ? `/api/chat/history?id=${conversationId}` : null,
    (url) => http.get(url).then((res) => res.data),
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
      const mapped: Message[] = msgs.map((m: any) => ({
        id: m.ID.toString(),
        role: m.Role,
        content: m.Content,
        images: m.Images ? JSON.parse(m.Images) : [],
        products: m.Products ? JSON.parse(m.Products) : [],
      }));
      setMessages(mapped);
    }
  }, [historyData]);

  useEffect(() => {
    setError(null);
  }, [conversationId, params.conversationId]);

  useEffect(() => {
    if (params.conversationId && user?.uid) {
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
  }, [params.sharedProduct, params.conversationId, user?.uid]);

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
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setPendingImage(null);
    setIsTyping(true);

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
      const res = await fetch(
        "http://192.168.1.28:3003/api/agents/tokio-agent/stream",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [...messages, userMsg].map((m) => ({
              role: m.role,
              content: m.content,
            })),
            conversationId,
            userId: user?.uid,
            productData: sharedProduct,
          }),
          signal: abortController.current.signal,
        },
      );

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

            if (data.type === "finish" && data.payload?.conversationId) {
              setConversationId(data.payload.conversationId);
            }
          } catch (e) {
            // skip invalid JSON
          }
        }
      }
    } catch (err: any) {
      if (err.name === "AbortError") return;
      setError(err?.message || "Failed to send message");
      setMessages((prev) => prev.filter((m) => m.id !== assistantId));
      setInput(userMsg.content);
      if (userMsg.images?.length) setPendingImage(userMsg.images[0]);
    } finally {
      setIsTyping(false);
      abortController.current = null;
    }
  }, [input, pendingImage, messages, conversationId, sharedProduct, user?.uid]);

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
