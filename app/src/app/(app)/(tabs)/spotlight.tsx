import React, { useState, useRef, useCallback, useEffect } from "react";
import { FlatList, KeyboardAvoidingView, Platform, TextInput, Pressable, StyleSheet, Animated, Easing, Alert } from "react-native";
import { useTheme } from "@shopify/restyle";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from 'expo-image-picker';
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";

interface Message {
  id: string;
  text: string;
  isUser: boolean;
  timestamp: Date;
}

export default function Spotlight() {
  const theme = useTheme<Theme>();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      text: "Hi! I'm Tokio, your AI stylist. I'm here to help you discover amazing fashion finds and create the perfect looks. What style are you going for today?",
      isUser: false,
      timestamp: new Date(),
    },
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const [inputText, setInputText] = useState("");
  const [inputHeight, setInputHeight] = useState(40);
  const flatListRef = useRef<FlatList>(null);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, []);

  const simulateResponse = useCallback(() => {
    setIsTyping(true);

    setTimeout(() => {
      const responses = [
        "Great choice! Let me find some pieces that would work perfectly for that style. What's your budget range?",
        "I love that aesthetic! Here are some trending pieces that would complement your look beautifully.",
        "Perfect! That style is so versatile. Are you looking for everyday wear or something more special?",
        "Excellent taste! I can suggest some amazing combinations that would nail that vibe. What colors do you gravitate toward?",
        "That's such a timeless style! Let me curate some options that would be perfect for you.",
        "Amazing! I have some fantastic recommendations that would elevate that look. What's the occasion?",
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
    }, 1200 + Math.random() * 800);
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

  const handleImageUpload = useCallback(async () => {
    if (isTyping) return;

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow access to your photo library to upload images.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      const imageMessage: Message = {
        id: Date.now().toString(),
        text: "I've uploaded an image for you to analyze! What do you think of this outfit?",
        isUser: true,
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, imageMessage]);
      scrollToBottom();

      setTimeout(() => {
        const responseMessage: Message = {
          id: (Date.now() + 1).toString(),
          text: "Great photo! I can see you have excellent taste. That outfit has some really nice elements - I love the color coordination! Would you like me to suggest similar pieces or help you style this differently for various occasions?",
          isUser: false,
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, responseMessage]);
        scrollToBottom();
      }, 1500);
    }
  }, [isTyping, scrollToBottom]);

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
      <Box marginVertical="s" alignItems="flex-start" paddingHorizontal="m">
        <Box
          backgroundColor="card"
          borderRadius="l"
          padding="m"
          flexDirection="row"
          alignItems="center"
          minWidth={50}
        >
          <Box width={20} height={20} marginRight="s" borderRadius="full" backgroundColor="primary" />
          <Box>
            <Text variant="caption" fontWeight="600" color="primary" marginBottom="xs">
              Tokio
            </Text>
            <Box flexDirection="row" alignItems="center">
              {[dot1, dot2, dot3].map((dot, index) => (
                <Animated.View
                  key={index}
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: theme.colors.mutedForeground,
                    marginHorizontal: 1,
                    opacity: dot,
                  }}
                />
              ))}
            </Box>
          </Box>
        </Box>
      </Box>
    );
  };

  const renderMessage = ({ item }: { item: Message }) => (
    <Box marginVertical="s" alignItems={item.isUser ? "flex-end" : "flex-start"} paddingHorizontal="m">
      {!item.isUser && (
        <Box flexDirection="row" alignItems="flex-start" maxWidth="85%">
          <Box width={20} height={20} marginRight="s" borderRadius="full" backgroundColor="primary" marginTop="xs" />
          <Box flex={1}>
            <Text variant="caption" fontWeight="600" color="primary" marginBottom="xs">
              Tokio
            </Text>
            <Box backgroundColor="card" borderRadius="l" padding="m">
              <Text variant="body" color="foreground" lineHeight={22}>
                {item.text}
              </Text>
            </Box>
          </Box>
        </Box>
      )}

      {item.isUser && (
        <Box maxWidth="85%" backgroundColor="primary" borderRadius="l" padding="m">
          <Text variant="body" color="primaryForeground" lineHeight={22}>
            {item.text}
          </Text>
        </Box>
      )}
    </Box>
  );

  const renderHeader = () => (
    <Box paddingHorizontal="m" paddingVertical="xl" alignItems="center">
      <Box width={60} height={60} borderRadius="full" backgroundColor="primary" marginBottom="m" alignItems="center" justifyContent="center">
        <Ionicons name="sparkles" size={28} color={theme.colors.primaryForeground} />
      </Box>
      <Text variant="header" marginBottom="s" color="primary">
        Tokio
      </Text>
      <Text variant="body" textAlign="center" color="mutedForeground" paddingHorizontal="l">
        Your personal AI stylist
      </Text>
      <Text variant="caption" textAlign="center" color="mutedForeground" paddingHorizontal="l" marginTop="s">
        Discover trending fashion, get style advice, and find your perfect look
      </Text>
    </Box>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <Box flex={1} backgroundColor="background">
        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderMessage}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={renderHeader}
          contentContainerStyle={{ paddingBottom: 16 }}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={scrollToBottom}
        />

        {isTyping && <TypingDots />}

        <Box backgroundColor="card" borderTopWidth={0.5} borderTopColor="border" paddingHorizontal="m" paddingVertical="m">
          <Box
            flexDirection="row"
            alignItems="flex-end"
            backgroundColor="background"
            borderRadius="xl"
            borderWidth={1}
            borderColor="border"
            paddingHorizontal="m"
            paddingVertical="s"
          >
            <Pressable
              onPress={handleImageUpload}
              disabled={isTyping}
              style={({ pressed }) => ({
                opacity: pressed || isTyping ? 0.6 : 1,
                marginRight: 8,
              })}
            >
              <Box
                backgroundColor="transparent"
                borderRadius="full"
                width={32}
                height={32}
                justifyContent="center"
                alignItems="center"
              >
                <Ionicons
                  name="image-outline"
                  size={20}
                  color={theme.colors.mutedForeground}
                />
              </Box>
            </Pressable>

            <TextInput
              style={[
                styles.input,
                {
                  color: theme.colors.foreground,
                  height: Math.max(40, Math.min(inputHeight, 120))
                }
              ]}
              value={inputText}
              onChangeText={setInputText}
              onContentSizeChange={(e) => {
                setInputHeight(e.nativeEvent.contentSize.height);
              }}
              placeholder="Ask Tokio about fashion, trends, or styling..."
              placeholderTextColor={theme.colors.mutedForeground}
              multiline
              maxLength={500}
              editable={!isTyping}
              onSubmitEditing={handleSend}
              submitBehavior="blurAndSubmit"
            />

            <Pressable
              onPress={handleSend}
              disabled={!inputText.trim() || isTyping}
              style={({ pressed }) => ({
                opacity: pressed || !inputText.trim() || isTyping ? 0.6 : 1,
                marginLeft: 8,
              })}
            >
              <Box
                backgroundColor={inputText.trim() && !isTyping ? "primary" : "muted"}
                borderRadius="full"
                width={32}
                height={32}
                justifyContent="center"
                alignItems="center"
              >
                <Ionicons
                  name="arrow-up"
                  size={18}
                  color={
                    inputText.trim() && !isTyping
                      ? theme.colors.primaryForeground
                      : theme.colors.mutedForeground
                  }
                />
              </Box>
            </Pressable>
          </Box>
        </Box>
      </Box>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    paddingVertical: 8,
    outlineWidth: 0,
    textAlignVertical: 'top',
  },
});
