import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  memo
} from "react";
import {
  KeyboardAvoidingView,
  Platform,
  TextInput,
  Pressable,
  StyleSheet,
  Animated,
  Easing,
  Alert,
  Image,
  TouchableOpacity,
  ViewStyle,
} from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { IMAGE_CDN } from "@/utils/cfg";
import useSWR from "swr";
import http from "@/utils/http";
import { useAuth } from "@/ctx/auth";
import { jwtDecode } from "jwt-decode";

interface SharedProduct {
  id: number;
  title: string;
  price: string;
  category: string;
  image?: string;
  fabric?: string;
  details?: Record<string, any>;
}

interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  images?: string[];
}

const TypingDots = memo(({ theme }: { theme: Theme }) => {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const createAnimation = (animatedValue: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(animatedValue, {
            toValue: 1,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(animatedValue, {
            toValue: 0,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
    };

    const anim1 = createAnimation(dot1, 0);
    const anim2 = createAnimation(dot2, 200);
    const anim3 = createAnimation(dot3, 400);

    anim1.start();
    anim2.start();
    anim3.start();

    return () => {
      anim1.stop();
      anim2.stop();
      anim3.stop();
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
        {[dot1, dot2, dot3].map((dot, index) => (
          <Animated.View
            key={index}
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

const MessageBubble = memo(({ item, theme }: { item: Message; theme: Theme }) => {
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
        <Text
          variant="body"
          color={isUser ? "primaryForeground" : "foreground"}
          lineHeight={22}
        >
          {item.content}
        </Text>
      </Box>
    </Box>
  );
});

export default function Spotlight() {
  const { accessToken } = useAuth();
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  
  const [messages, setMessages] = useState<Message[]>([]);
  const [sharedProduct, setSharedProduct] = useState<SharedProduct | null>(null);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [inputHeight, setInputHeight] = useState(24);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [input, setInput] = useState("");

  const flashListRef = useRef<any>(null);
  const productAnimation = useRef(new Animated.Value(0)).current;

  // Use SWR to load history if conversationId changes
  const { data: historyData, error: historyError } = useSWR(
    conversationId ? `/api/chat/history?id=${conversationId}` : null,
    (url) => http.get(url).then(res => res.data)
  );

  useEffect(() => {
    if (historyData) {
      const msgs = historyData.messages || [];
      const mapped: Message[] = msgs.map((m: any) => ({
        id: m.ID.toString(),
        role: m.Role,
        content: m.Content,
        images: m.Images ? JSON.parse(m.Images) : []
      }));
      setMessages(mapped);
    }
  }, [historyData]);

  useEffect(() => {
    if (params.conversationId && accessToken) {
      const id = parseInt(params.conversationId as string, 10);
      if (!isNaN(id)) {
        setConversationId(id);
        setSharedProduct(null);
      }
    } else if (params.sharedProduct) {
      try {
        const product = JSON.parse(params.sharedProduct as string) as SharedProduct;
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
      } catch (error) {
        console.error("Failed to parse shared product:", error);
      }
    } else if (messages.length === 0 && !params.conversationId) {
      setMessages([
        {
          id: "init-0",
          role: "assistant",
          content: "Hi! I'm Tokio, your AI stylist. I'm here to help you discover amazing fashion finds. What style are you going for today?",
        },
      ]);
    }
  }, [params.sharedProduct, params.conversationId, accessToken]);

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

    let uid = 0;
    if (accessToken) {
      try {
        const decoded = jwtDecode<any>(accessToken);
        uid = decoded.uid ? parseInt(decoded.uid, 10) : 0;
      } catch (e) {
        console.error("JWT decode error:", e);
      }
    }

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
      images: pendingImage ? [pendingImage] : [],
    };

    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setPendingImage(null);
    setIsTyping(true);

    try {
      const res = await http.post("http://localhost:8000/chat", {
        messages: [...messages, userMsg].map(m => ({ role: m.role, content: m.content })),
        conversation_id: conversationId,
        user_id: uid,
        product_data: sharedProduct
      });

      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: res.data.reply,
      };

      setMessages(prev => [...prev, assistantMsg]);
      
      if (!conversationId && res.data.conversation_id) {
        setConversationId(res.data.conversation_id);
      }
    } catch (err) {
      console.error("Chat error:", err);
      Alert.alert("Error", "Failed to send message.");
    } finally {
      setIsTyping(false);
    }
  }, [input, pendingImage, messages, conversationId, sharedProduct, accessToken]);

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

    const { status: mediaStatus } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (mediaStatus !== "granted") {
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
        console.error("Upload failed", e);
        Alert.alert("Upload failed", "Could not upload image");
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
          estimatedItemSize={200}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={scrollToBottom}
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
                    : pendingImage /* local uri */,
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

          <Box flexDirection="row" alignItems="flex-end" gap="s">
            <Pressable
              onPress={handleImageUpload}
              disabled={isTyping}
              style={({ pressed }) => ({
                opacity: pressed ? 0.6 : 1,
                paddingBottom: 6,
              })}
            >
              <Box
                width={38}
                height={38}
                borderRadius="full"
                backgroundColor="card"
                justifyContent="center"
                alignItems="center"
                borderWidth={1}
                borderColor="border"
              >
                <MaterialIcons
                  name="add"
                  size={24}
                  color={theme.colors.foreground}
                />
              </Box>
            </Pressable>

            <Box
              flex={1}
              flexDirection="row"
              alignItems="flex-end"
              backgroundColor="card"
              borderRadius="xl"
              borderWidth={1}
              borderColor="border"
              paddingLeft="m"
              paddingRight="s"
              paddingVertical="s"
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

            <Pressable
                onPress={handleSend}
                disabled={(!input.trim() && !pendingImage) || isTyping}
                style={{ marginBottom: 3 }}
              >
                <Animated.View
                  style={{
                    opacity: !input.trim() && !pendingImage ? 0.5 : 1,
                    transform: [
                      { scale: !input.trim() && !pendingImage ? 0.9 : 1 },
                    ],
                  }}
                >
                  <Box
                    backgroundColor={
                      input.trim() || pendingImage ? "primary" : "muted"
                    }
                    borderRadius="full"
                    width={32}
                    height={32}
                    justifyContent="center"
                    alignItems="center"
                  >
                    <MaterialIcons
                      name="arrow-upward"
                      size={18}
                      color={
                        input.trim() || pendingImage
                          ? theme.colors.primaryForeground
                          : theme.colors.mutedForeground
                      }
                    />
                  </Box>
                </Animated.View>
              </Pressable>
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
    paddingTop: 4,
    paddingBottom: 4,
    marginRight: 8,
    textAlignVertical: "center",
    maxHeight: 100,
  },
});
