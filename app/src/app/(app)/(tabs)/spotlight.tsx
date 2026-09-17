import React, { useRef, useMemo, memo, useState, useEffect, useCallback } from "react";
import {
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Keyboard,
  ScrollView,
  View,
  ViewStyle,
  Platform,
  Linking,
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
import * as Crypto from "expo-crypto";
import { useLocalSearchParams, router, useNavigation } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Theme } from "@/theme";
import { Message, SharedProduct, ContentBlock, Product } from "@/types/chat";
import { usePaywall } from "@/ctx/paywall";
import { Shimmer } from "@/components/ui/shimmer";
import CatSvg from "@/assets/svg/undraw_cat.svg";
import { DesktopContainer } from "@/components/ui/container";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "@/libs/toast";
import { toMsg } from "@/libs/error";
import { AxiosError, isAxiosError } from "axios";
import EventSource, { ErrorEvent } from "react-native-sse";
import http, { getAuthHeaders } from "@/libs/http";
import { logoutEmitter } from "@/utils/logout";
import { AGENT_URL } from "@/utils/cfg";
import Markdown, { ASTNode, type RenderRules } from "react-native-markdown-display";
import { widgetRegistry } from "@/components/chat/registry";
import "@/components/chat/search-sheet";
import "@/components/chat/tryon-sheet";
import { TryOnViewer } from "@/components/chat/tryon-viewer";
import { TryOnCard, TryOnStatus } from "@/components/chat/tryon-sheet";
import { TryOnBlock } from "@/types/chat";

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
  ({
    item,
    onOpenArtifact,
    onPeek,
  }: {
    item: Message;
    onOpenArtifact?: (id: string) => void;
    onPeek?: (productId: string) => void;
  }) => {
    const theme = useTheme<Theme>();
    const isUser = item.role === "user";

    const bubbleStyle: ViewStyle = {
      borderBottomRightRadius: isUser ? 4 : 20,
      borderBottomLeftRadius: isUser ? 20 : 4,
    };

    const fg = isUser ? theme.colors.primaryForeground : theme.colors.foreground;
    const codeBg = isUser ? "rgba(255,255,255,0.15)" : theme.colors.muted;
    const borderClr = isUser ? "rgba(255,255,255,0.25)" : theme.colors.mutedForeground + "33";

    const mdStyles = useMemo(
      () =>
        StyleSheet.create({
          // base
          body: { color: fg, fontSize: 16, lineHeight: 22 },
          paragraph: {
            marginTop: 0,
            marginBottom: 8,
            flexWrap: "wrap",
            flexDirection: "row",
            alignItems: "flex-start",
            justifyContent: "flex-start",
            width: "100%",
          },
          inline: { color: fg },
          text: { color: fg },
          textgroup: { color: fg },
          span: { color: fg },
          hardbreak: { width: "100%", height: 1 },
          softbreak: {},
          pre: {},

          // headings
          heading1: {
            flexDirection: "row",
            color: fg,
            fontSize: 22,
            fontWeight: "700",
            marginTop: 4,
            marginBottom: 8,
          },
          heading2: {
            flexDirection: "row",
            color: fg,
            fontSize: 20,
            fontWeight: "700",
            marginTop: 4,
            marginBottom: 6,
          },
          heading3: {
            flexDirection: "row",
            color: fg,
            fontSize: 18,
            fontWeight: "600",
            marginTop: 4,
            marginBottom: 4,
          },
          heading4: {
            flexDirection: "row",
            color: fg,
            fontSize: 16,
            fontWeight: "600",
            marginBottom: 4,
          },
          heading5: {
            flexDirection: "row",
            color: fg,
            fontSize: 15,
            fontWeight: "600",
            marginBottom: 2,
          },
          heading6: {
            flexDirection: "row",
            color: fg,
            fontSize: 14,
            fontWeight: "600",
            marginBottom: 2,
          },

          // inline marks
          strong: { fontWeight: "700", color: fg },
          em: { fontStyle: "italic", color: fg },
          s: { textDecorationLine: "line-through", color: fg },
          link: {
            color: isUser ? theme.colors.primaryForeground : theme.colors.primary,
            fontWeight: "700",
          },

          // code
          code_inline: {
            color: fg,
            backgroundColor: codeBg,
            fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
            fontSize: 13,
            borderRadius: 4,
            paddingHorizontal: 4,
            paddingVertical: 2,
          },
          fence: {
            color: fg,
            backgroundColor: codeBg,
            fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
            fontSize: 13,
            borderRadius: 8,
            padding: 12,
            marginVertical: 8,
          },
          code_block: {
            color: fg,
            backgroundColor: codeBg,
            fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
            fontSize: 13,
            borderRadius: 8,
            padding: 12,
            marginVertical: 8,
          },

          // blockquote
          blockquote: {
            backgroundColor: codeBg,
            borderLeftWidth: 3,
            borderLeftColor: fg,
            paddingHorizontal: 12,
            paddingVertical: 4,
            marginVertical: 8,
            borderRadius: 2,
          },

          // lists
          bullet_list: { marginVertical: 4 },
          ordered_list: { marginVertical: 4 },
          list_item: { flexDirection: "row", marginVertical: 2, justifyContent: "flex-start" },
          bullet_list_icon: { color: fg, marginRight: 6, marginLeft: 2, lineHeight: 22 },
          bullet_list_content: { flex: 1 },
          ordered_list_icon: {
            color: fg,
            marginRight: 6,
            marginLeft: 2,
            lineHeight: 22,
            minWidth: 20,
          },
          ordered_list_content: { flex: 1 },

          // hr
          hr: { backgroundColor: borderClr, height: 1, marginVertical: 12 },

          // table
          table: {
            borderWidth: 1,
            borderColor: borderClr,
            borderRadius: 8,
            marginVertical: 8,
            overflow: "hidden",
          },
          thead: { backgroundColor: codeBg },
          tbody: {},
          th: {
            color: fg,
            fontWeight: "700",
            padding: 8,
            borderWidth: 0.5,
            borderColor: borderClr,
            flex: 1,
          },
          tr: { borderBottomWidth: 0.5, borderColor: borderClr, flexDirection: "row" },
          td: { color: fg, padding: 8, borderWidth: 0.5, borderColor: borderClr, flex: 1 },

          // image
          image: { borderRadius: 8, marginVertical: 8, flex: 1 },

          blocklink: { flex: 1, borderColor: borderClr, borderBottomWidth: 1 },
        }),
      [borderClr, codeBg, fg],
    );

    const rules = useMemo<RenderRules>(() => {
      const isUser = item.role === "user";
      const fg = isUser ? theme.colors.primaryForeground : theme.colors.foreground;
      const codeBg = isUser ? "rgba(255,255,255,0.15)" : theme.colors.muted;

      return {
        text: (node: ASTNode, _children, _parentNodes, styles, inheritedStyles) => (
          <Text key={node.key} style={[styles.text, inheritedStyles]}>
            {node.content}
          </Text>
        ),
        textgroup: (node: ASTNode, children, _parentNodes, styles) => (
          <Text key={node.key} style={styles.textgroup}>
            {children}
          </Text>
        ),
        inline: (node: ASTNode, children, _parentNodes, styles) => (
          <Text key={node.key} style={styles.inline}>
            {children}
          </Text>
        ),
        span: (node: ASTNode, children, _parentNodes, styles) => (
          <Text key={node.key} style={styles.span}>
            {children}
          </Text>
        ),
        strong: (node: ASTNode, children, _parentNodes, styles) => (
          <Text key={node.key} style={styles.strong}>
            {children}
          </Text>
        ),
        em: (node: ASTNode, children, _parentNodes, styles) => (
          <Text key={node.key} style={styles.em}>
            {children}
          </Text>
        ),
        s: (node: ASTNode, children, _parentNodes, styles) => (
          <Text key={node.key} style={styles.s}>
            {children}
          </Text>
        ),
        fence: (node: ASTNode, _children, _parentNodes, styles) => {
          let content = node.content;
          if (typeof content === "string" && content.charAt(content.length - 1) === "\n") {
            content = content.substring(0, content.length - 1);
          }
          return (
            <Text key={node.key} style={styles.fence}>
              {content}
            </Text>
          );
        },
        code_inline: (node: ASTNode) => (
          <Text
            key={node.key}
            style={{
              color: fg,
              backgroundColor: codeBg,
              fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
              fontSize: 13,
              borderRadius: 3,
            }}
          >
            {`\u200B${node.content}\u200B`}
          </Text>
        ),
        link: (node: ASTNode, children, _parentNodes, styles, inheritedStyles) => {
          const href = String(node.attributes?.href ?? "");
          const peeks = (id: string) => {
            let clean: string;
            try {
              clean = decodeURIComponent(id);
            } catch {
              return;
            }
            onPeek?.(clean);
          };
          if (href.startsWith("product:")) {
            return (
              <Text
                key={node.key}
                style={[inheritedStyles, styles.link]}
                onPress={() => peeks(href.slice("product:".length))}
              >
                {children}
              </Text>
            );
          }
          return (
            <Text
              key={node.key}
              style={[inheritedStyles, styles.link]}
              onPress={() => Linking.openURL(href)}
            >
              {children}
            </Text>
          );
        },
      };
    }, [item.role, theme, onPeek]);

    if (!isUser && item.content.length === 0) return null;

    const sharedProductBlocks = item.content.filter((b) => b.type === "shared_product");
    const tryOnBlocks = item.content.filter((b) => b.type === "try_on");
    const artifactBlocks = item.content.filter(
      (b) => b.type !== "try_on" && widgetRegistry.get(b.type) !== undefined,
    );
    const innerBlocks = item.content.filter(
      (b) => b.type === "text" || b.type === "image_url" || b.type === "image_private",
    );

    const hasText = innerBlocks.some((b) => b.type === "text" && b.text.trim().length > 0);
    const hasPrivatePhoto = innerBlocks.some((b) => b.type === "image_private");

    return (
      <Box
        marginVertical="s"
        paddingHorizontal="m"
        alignItems={isUser ? "flex-end" : "flex-start"}
        testID={`chat-bubble-${item.role}`}
      >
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
          tryOnBlocks.map((block, idx) => {
            if (block.type !== "try_on") return null;
            return <TryOnInline key={`tryon-${idx}`} block={block} />;
          })}

        {onOpenArtifact &&
          artifactBlocks.map((block, idx) => {
            const def = widgetRegistry.get(block.type);
            if (def) {
              return (
                <Box key={idx} marginTop="s" width="85%">
                  {def.renderBubble({
                    threadId: null,
                    onOpen: () => onOpenArtifact(item.id),
                    onClose: () => {},
                    isActive: false,
                    message: item,
                    block: block,
                  })}
                </Box>
              );
            }
            return null;
          })}

        {hasPrivatePhoto && !hasText && (
          <Box
            maxWidth="85%"
            backgroundColor="card"
            borderRadius="xl"
            padding="m"
            style={bubbleStyle}
            flexDirection="row"
            alignItems="center"
            gap="s"
          >
            <MaterialIcons name="lock-outline" size={18} color={theme.colors.mutedForeground} />
            <Text variant="caption" color="mutedForeground" flex={1}>
              Photo hidden for privacy. Your images are never saved in chat history.
            </Text>
          </Box>
        )}

        {hasText && (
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
              if (block.type === "image_private") return null;
              if (block.type === "text") {
                return (
                  <Markdown key={idx} style={mdStyles} rules={rules} mergeStyle={false}>
                    {block.text}
                  </Markdown>
                );
              }
              return null;
            })}
          </Box>
        )}
      </Box>
    );
  },
);
MessageBubble.displayName = "MessageBubble";

function TryOnInline({ block }: { block: TryOnBlock }) {
  const queryClient = useQueryClient();
  const { show } = usePaywall();
  const [photo, setPhoto] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [viewerImage, setViewerImage] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const stepTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTicker = () => {
    if (stepTimer.current) {
      clearInterval(stepTimer.current);
      stepTimer.current = null;
    }
  };
  useEffect(() => stopTicker, []);

  const gen = useMutation({
    mutationFn: async (userImage: string) => {
      const fd = new FormData();
      if (Platform.OS === "web") {
        const blob = await fetch(userImage).then((r) => r.blob());
        fd.append("user_image", blob, "user.jpg");
      } else {
        const name = userImage.split("/").pop() || "user.jpg";
        const match = /\.(png|webp)$/i.exec(name);
        const type = match ? `image/${match[1].toLowerCase()}` : "image/jpeg";
        fd.append("user_image", {
          uri: userImage,
          name: /\.(jpg|jpeg|png|webp)$/i.test(name) ? name : `${name}.jpg`,
          type,
        } as unknown as Blob);
      }
      fd.append("product_id", block.productId);
      const { data } = await http.post<{ image: string }>("/api/tryon", fd, {
        timeout: 300_000,
      });
      return data;
    },
    onSuccess: (data) => {
      stopTicker();
      queryClient.invalidateQueries({ queryKey: ["/credits"] });
      setResult(data.image);
    },
    onError: (err) => {
      stopTicker();
      if (isAxiosError(err)) {
        if (err.response?.status === 402) return;
        if (!err.response) {
          toast.error("Network error or request timed out. Please try again.");
          return;
        }
      }
      toast.error(toMsg(err));
    },
  });

  const generate = (userImage: string) => {
    stopTicker();
    setStep(0);
    stepTimer.current = setInterval(() => setStep((s) => Math.min(s + 1, 2)), 4000);
    gen.mutate(userImage);
  };

  const pickPhoto = async () => {
    if (gen.isPending) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      toast.error("Please allow photo access to continue.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (!res.canceled && res.assets[0]) {
      if (res.assets[0].fileSize && res.assets[0].fileSize > 10 * 1024 * 1024) {
        toast.error("Image too large (max 10MB)");
        return;
      }
      setPhoto(res.assets[0].uri);
      gen.reset();
    }
  };

  const paywalled =
    gen.isError && (gen.error as { response?: { status?: number } })?.response?.status === 402;
  useEffect(() => {
    if (paywalled) {
      const d = (gen.error as { response?: { data?: { title?: string; description?: string } } })
        ?.response?.data;
      show({ title: d?.title, description: d?.description });
    }
  }, [paywalled, gen.error, show]);

  const status: TryOnStatus = result
    ? { kind: "done", image: result }
    : gen.isPending
      ? { kind: "generating", step }
      : gen.isError
        ? {
            kind: "error",
            message: paywalled ? "Not enough credits for this try-on." : toMsg(gen.error),
          }
        : { kind: "ask-photo", photo };

  return (
    <Box marginTop="s" width="85%">
      <TryOnCard
        block={block}
        status={status}
        onPickPhoto={pickPhoto}
        onGenerate={() => photo && generate(photo)}
        onRetry={() => photo && generate(photo)}
        onExpand={setViewerImage}
      />
      <TryOnViewer image={viewerImage} title={block.title} onClose={() => setViewerImage(null)} />
    </Box>
  );
}

export default function Spotlight() {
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
  const [activeModal, setActiveModal] = useState<{ msgId: string; blockType: string } | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);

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

  useEffect(() => () => esRef.current?.close(), []);

  useEffect(() => {
    if (history?.title) navigation.setOptions({ title: history.title });
  }, [history?.title, navigation]);

  useEffect(() => {
    sharedProductAnim.value = withSpring(sharedProduct ? 1 : 0);
  }, [sharedProduct, sharedProductAnim]);

  const animatedSharedProductStyle = useAnimatedStyle(() => ({
    opacity: sharedProductAnim.value,
    transform: [{ translateY: (1 - sharedProductAnim.value) * 10 }],
    marginBottom: sharedProductAnim.value > 0 ? 12 : 0,
  }));

  const messages: Message[] = useMemo(() => history?.messages ?? [], [history?.messages]);

  const send = async (): Promise<void> => {
    if (isTyping) {
      if (esRef.current) {
        esRef.current.close();
        setIsTyping(false);
      }
      return;
    }
    if (!draft.text.trim() && !draft.imageUri) return;
    Keyboard.dismiss();

    let tid = threadId;
    if (!tid) {
      tid = Crypto.randomUUID();
      router.replace(`/spotlight?threadId=${tid}`);
      queryClient.invalidateQueries({ queryKey: [`${AGENT_URL}/api/chat/threads`] });
    }

    const userContent: ContentBlock[] = [];
    if (draft.text.trim()) userContent.push({ type: "text", text: draft.text.trim() });
    if (draft.imageUri) userContent.push({ type: "image_url", image_url: { url: draft.imageUri } });
    if (sharedProduct) userContent.push({ type: "shared_product", product: sharedProduct });

    const userMsg: Message = {
      id: Crypto.randomUUID(),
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

    streamChat(userMsg, tid);
  };

  const streamChat = async (userMsg: Message, tid: string) => {
    setIsTyping(true);
    const assistantId = Crypto.randomUUID();

    queryClient.setQueryData(
      ["chat-history", tid],
      (old: { messages: Message[]; title?: string } | undefined) => ({
        ...old,
        messages: [...(old?.messages || []), { id: assistantId, role: "assistant", content: [] }],
      }),
    );

    const connect = async (authHeaders: Record<string, string>, attempt: number) => {
      const es = new EventSource(`${AGENT_URL}/api/chat`, {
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
          } else if (choice?.type === "tool_result" && choice?.tool_name === "search") {
            const newProducts: Product[] = choice.result || [];
            queryClient.setQueryData(
              ["chat-history", tid],
              (old: { messages: Message[]; title?: string } | undefined) => ({
                ...old,
                messages: (old?.messages || []).map((m: Message) => {
                  if (m.id !== assistantId) return m;

                  const hasProductList = m.content.some(
                    (b: ContentBlock) => b.type === "product_list",
                  );

                  if (hasProductList) {
                    return {
                      ...m,
                      content: m.content.map((b: ContentBlock) =>
                        b.type === "product_list"
                          ? {
                              ...b,
                              products: [...b.products, ...newProducts].filter(
                                (p, index, self) => self.findIndex((s) => s.id === p.id) === index,
                              ),
                            }
                          : b,
                      ),
                    };
                  } else {
                    return {
                      ...m,
                      content: [
                        ...m.content,
                        {
                          type: "product_list" as const,
                          source: "search" as const,
                          products: newProducts,
                        },
                      ],
                    };
                  }
                }),
              }),
            );
          } else if (choice?.type === "tool_result" && choice?.tool_name === "tryon") {
            const r = choice.result as TryOnBlock | null;
            if (!r || (r as { supported?: boolean }).supported === false) return;
            queryClient.setQueryData(
              ["chat-history", tid],
              (old: { messages: Message[]; title?: string } | undefined) => ({
                ...old,
                messages: (old?.messages || []).map((m: Message) => {
                  if (m.id !== assistantId) return m;
                  if (m.content.some((b: ContentBlock) => b.type === "try_on")) return m;
                  return {
                    ...m,
                    content: [
                      ...m.content,
                      {
                        type: "try_on" as const,
                        productId: String(r.productId),
                        title: r.title,
                        brand: r.brand,
                        price: r.price,
                        currency: r.currency,
                        garmentImage: r.garmentImage,
                      },
                    ],
                  };
                }),
              }),
            );
          }
        } catch {
          // malformed SSE frame — skip
        }
      });

      es.addEventListener("error", async (e) => {
        es.close();
        const errEvent = e as ErrorEvent;
        const status = errEvent.xhrStatus;

        let parsed: { title?: string; description?: string; error?: string } = {};
        try {
          if (errEvent.message) parsed = JSON.parse(errEvent.message);
        } catch {
          // ignore parse errors
        }

        if (status === 401 && attempt === 0) {
          const fresh = await getAuthHeaders();
          if (fresh.Authorization) {
            setIsTyping(true);
            connect(fresh, 1);
            return;
          }
        }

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

        if (status === 402) {
          show({
            title: parsed.title,
            description: parsed.description,
          });
        } else if (status === 409 && parsed.error) {
          toast.error(parsed.error);
        } else if (status === 401) {
          toast.error("Session expired. Please log in again.");
          logoutEmitter.emit();
        } else {
          toast.error(
            parsed.error || "Connection failed. Please check your internet and try again.",
          );
        }
      });
    };

    try {
      const authHeaders = await getAuthHeaders();
      await connect(authHeaders, 0);
    } catch (err) {
      if (err instanceof AxiosError && err.response?.status === 402) return;
      toast.error(toMsg(err));
      setIsTyping(false);
    }
  };

  const openArtifact = useCallback(
    (id: string) => {
      const msg = messages.find((m) => m.id === id);
      const block = msg?.content.find((b) => widgetRegistry.get(b.type) !== undefined);
      if (!block) return;
      setActiveModal({ msgId: id, blockType: block.type });
    },
    [messages],
  );

  const openProduct = useCallback(
    (msgId: string, productId: string) => {
      const id = String(productId);
      const msg = messages.find((m) => m.id === msgId);
      if (!msg) return;
      const exact = msg.content.find(
        (b) => b.type === "product_list" && b.products.some((p) => String(p.id) === id),
      );
      const block = exact ?? msg.content.find((b) => b.type === "product_list");
      if (!block) return;
      setHighlightId(exact ? id : null);
      setActiveModal({ msgId, blockType: block.type });
    },
    [messages],
  );

  const suggestPrompts = ["Outfit ideas for a wedding", "What should I wear on a first date?"];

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
          renderItem={({ item }) => (
            <MessageBubble
              item={item}
              onOpenArtifact={openArtifact}
              onPeek={(id) => openProduct(item.id, id)}
            />
          )}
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
                  <MaterialIcons name="error-outline" size={48} color={theme.colors.destructive} />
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
                    Hi! I&apos;m tokio
                  </Text>
                  <Text
                    variant="body"
                    textAlign="center"
                    color="mutedForeground"
                    marginVertical="m"
                  >
                    Not sure what to wear? That&apos;s what I&apos;m here for.
                  </Text>
                  <Box width="100%" gap="s">
                    {suggestPrompts.map((t) => (
                      <TouchableOpacity
                        key={t}
                        testID={`suggestion-prompt`}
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

      <KeyboardStickyView
        offset={{ closed: 0, opened: Platform.OS === "android" ? 0 : insets.bottom + 50 }}
      >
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

            <Box flexDirection="row" alignItems="flex-end" gap="s">
              <TouchableOpacity
                onPressOut={async () => {
                  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
                  if (status !== "granted") return;
                  const result = await ImagePicker.launchImageLibraryAsync({
                    mediaTypes: ["images"],
                    quality: 0.9,
                    base64: true,
                    preferredAssetRepresentationMode:
                      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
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
                  testID="spotlight-input"
                  style={[
                    styles.input,
                    {
                      height: draft.height ? Math.min(draft.height, 120) : undefined,
                      color: theme.colors.foreground,
                    },
                  ]}
                  value={draft.text}
                  onChangeText={(t) => setDraft((prev) => ({ ...prev, text: t }))}
                  onContentSizeChange={(e) => {
                    const height = e?.nativeEvent?.contentSize?.height;
                    if (height !== undefined) {
                      setDraft((prev) => ({ ...prev, height }));
                    }
                  }}
                  placeholder="Message tokio..."
                  placeholderTextColor={theme.colors.mutedForeground}
                  multiline
                  onKeyPress={(e) => {
                    const event = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                    if (Platform.OS === "web" && event.key === "Enter" && !event.shiftKey) {
                      e.preventDefault();
                      if (draft.text.trim() || draft.imageUri || isTyping) {
                        send();
                      }
                    }
                  }}
                />
                <TouchableOpacity
                  testID="spotlight-send-btn"
                  onPressOut={send}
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

      {activeModal &&
        (() => {
          const msg = messages.find((m) => m.id === activeModal.msgId);
          const block = msg?.content.find((b) => b.type === activeModal.blockType);
          const def = widgetRegistry.get(activeModal.blockType);
          if (msg && block && def && def.renderModal) {
            return def.renderModal({
              threadId,
              onOpen: () => {},
              onClose: () => {
                setActiveModal(null);
                setHighlightId(null);
              },
              isActive: true,
              message: msg,
              block: block,
              highlightId,
            });
          }
          return null;
        })()}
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
