import React, { useState, useRef, useCallback, useEffect, ComponentRef } from "react";
import { KeyboardAvoidingView, Platform, TextInput, Pressable, StyleSheet, Animated, Easing, Alert, Image, TouchableOpacity, ViewStyle } from "react-native";
import { FlashList, type FlashListProps } from "@shopify/flash-list";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { IMAGE_CDN } from "@/utils/cfg";

interface Message {
  id: string;
  text: string;
  isUser: boolean;
  timestamp: Date;
}

interface SharedProduct {
  id: number;
  title: string;
  price: string;
  category: string;
  image?: string;
  fabric?: string;
  details?: Record<string, any>;
}

export default function Spotlight() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const [sharedProduct, setSharedProduct] = useState<SharedProduct | null>(null);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      text: "Hi! I'm Tokio, your AI stylist. I'm here to help you discover amazing fashion finds. What style are you going for today?",
      isUser: false,
      timestamp: new Date(),
    },
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const [inputText, setInputText] = useState("");
  const [inputHeight, setInputHeight] = useState(24);
  const flashListRef = useRef<ComponentRef<typeof FlashList<Message>>>(null);
  const productAnimation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (params.sharedProduct) {
      try {
        const product = JSON.parse(params.sharedProduct as string) as SharedProduct;
        setSharedProduct(product);

        Animated.sequence([
          Animated.spring(productAnimation, {
            toValue: 1,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          })
        ]).start();

        setMessages([{
          id: "1",
          text: `Hi! I see you've shared "${product.title}". How can I help you style this?`,
          isUser: false,
          timestamp: new Date(),
        }]);
      } catch (error) {
        console.error('Failed to parse shared product:', error);
      }
    }
  }, [params.sharedProduct]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      flashListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, []);

  const simulateResponse = useCallback(() => {
    setIsTyping(true);

    setTimeout(() => {
      const responses = [
        "That's a great choice! Here are some matching items.",
        "I can definitely help you with that style.",
        "Based on your preference, I'd suggest going for earth tones.",
        "That look is trending right now!",
        "Let me check my database for the best matches.",
      ];

      const response = responses[Math.floor(Math.random() * responses.length)];

      const newMessage: Message = {
        id: Date.now().toString(),
        text: response,
        isUser: false,
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, newMessage]);
      setIsTyping(false);
      scrollToBottom();
    }, 1500);
  }, [scrollToBottom]);

  const handleSend = useCallback(() => {
    if (!inputText.trim() || isTyping) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      text: inputText.trim(),
      isUser: true,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInputText("");
    scrollToBottom();
    simulateResponse();
  }, [inputText, isTyping, simulateResponse, scrollToBottom]);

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
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow access to your photo library.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled) {
      // Handle upload logic here
    }
  }, [isTyping]);

  const TypingDots = () => {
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
    }, []);

    return (
      <Box marginVertical="s" paddingHorizontal="m">
        <Box
          backgroundColor="card"
          borderRadius="xl"
          borderBottomLeftRadius={"s"}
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
  };

  const renderMessage = ({ item }: { item: Message }) => {
    const bubbleStyle: ViewStyle = {
      borderBottomRightRadius: item.isUser ? 4 : 20,
      borderBottomLeftRadius: item.isUser ? 20 : 4,
    };

    return (
      <Box
        marginVertical="s"
        alignItems={item.isUser ? "flex-end" : "flex-start"}
        paddingHorizontal="m"
      >
        <Box
          maxWidth="80%"
          backgroundColor={item.isUser ? "primary" : "card"}
          borderRadius="xl"
          padding="m"
          style={bubbleStyle}
        >
          <Text
            variant="body"
            color={item.isUser ? "primaryForeground" : "foreground"}
            lineHeight={22}
          >
            {item.text}
          </Text>
        </Box>
      </Box>
    );
  };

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
          renderItem={renderMessage}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            paddingBottom: 20,
            paddingTop: 60
          }}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={scrollToBottom}
        />

        {isTyping && <TypingDots />}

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
              <Box flexDirection="row" alignItems="center" justifyContent="space-between">
                <Box flexDirection="row" alignItems="center" flex={1}>
                  <Box width={4} height={38} backgroundColor="primary" borderRadius="full" marginRight="s" />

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
                  <Box width={24} height={24} alignItems="center" justifyContent="center" borderRadius="full" backgroundColor="muted">
                    <MaterialIcons name="close" size={14} color={theme.colors.mutedForeground} />
                  </Box>
                </TouchableOpacity>
              </Box>
            </Animated.View>
          )}

          <Box flexDirection="row" alignItems="flex-end" gap="s">
            <Pressable
              onPress={handleImageUpload}
              disabled={isTyping}
              style={({ pressed }) => ({
                opacity: pressed ? 0.6 : 1,
                paddingBottom: 6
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
                <MaterialIcons name="add" size={24} color={theme.colors.foreground} />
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
                  }
                ]}
                value={inputText}
                onChangeText={setInputText}
                onContentSizeChange={(e) => setInputHeight(e.nativeEvent.contentSize.height)}
                placeholder={sharedProduct ? "Ask about styling..." : "Message Tokio..."}
                placeholderTextColor={theme.colors.mutedForeground}
                multiline
                maxLength={1000}
                editable={!isTyping}
              />

              <Pressable
                onPress={handleSend}
                disabled={!inputText.trim() || isTyping}
                style={{ marginBottom: 3 }}
              >
                <Animated.View style={{
                  opacity: !inputText.trim() ? 0.5 : 1,
                  transform: [{ scale: !inputText.trim() ? 0.9 : 1 }]
                }}>
                  <Box
                    backgroundColor={inputText.trim() ? "primary" : "muted"}
                    borderRadius="full"
                    width={32}
                    height={32}
                    justifyContent="center"
                    alignItems="center"
                  >
                    <MaterialIcons
                      name="arrow-upward"
                      size={18}
                      color={inputText.trim() ? theme.colors.primaryForeground : theme.colors.mutedForeground}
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
    textAlignVertical: 'center',
    maxHeight: 100,
    outlineWidth: 0,
  },
});
