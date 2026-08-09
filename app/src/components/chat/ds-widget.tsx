import React, { useRef, useEffect } from "react";
import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheetModal, BottomSheetScrollView, BottomSheetBackdrop } from "@gorhom/bottom-sheet";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { Box, Text } from "@/components/ui/primitives";
import { ProductCard } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Theme } from "@/theme";
import { Product, Message, ContentBlock } from "@/types/chat";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toast } from "@/libs/toast";
import http from "@/libs/http";
import { AGENT_URL } from "@/utils/cfg";
import { router } from "expo-router";
import { getImageUri } from "@/utils/image";
import { widgetRegistry, workflowRegistry, WidgetContext } from "./registry";
import { Artifact } from "./artifact";
import { useLayout } from "@/hooks/use-layout";

const AGENT_WORKFLOW_TIMEOUT_MS = 300_000;

const toastResumeError = (err: unknown) => {
  if (err instanceof AxiosError && err.response?.status === 402) return;
  const msg =
    err instanceof AxiosError
      ? String(err.response?.data?.["error"] || "Something went wrong.")
      : "Something went wrong.";
  toast.error(msg);
};

function SearchSheetModal({ ctx }: { ctx: WidgetContext }) {
  const theme = useTheme<Theme>();
  const { isDesktop, width: windowWidth } = useLayout();
  const insets = useSafeAreaInsets();
  const sheetRef = useRef<BottomSheetModal>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (ctx.isActive) {
      sheetRef.current?.present();
    } else {
      sheetRef.current?.dismiss();
    }
  }, [ctx.isActive]);

  const { mutateAsync: resumeDs, isPending: dsResuming } = useMutation({
    mutationFn: async ({
      runId,
      resumeData,
    }: {
      runId: string;
      resumeData: Record<string, unknown>;
    }) => {
      const res = await http.post(
        `${AGENT_URL}/api/workflow/deep-search/resume`,
        {
          runId,
          threadId: ctx.threadId || "",
          resumeData,
        },
        { timeout: AGENT_WORKFLOW_TIMEOUT_MS },
      );
      return res.data;
    },
  });

  const block = ctx.block as Extract<typeof ctx.block, { type: "deep_search" | "product_list" }>;
  const isDeepSearch = block.type === "deep_search";
  const stage = isDeepSearch ? block.stage : "pick";
  const round = isDeepSearch ? block.round : 1;
  const products = block.products || [];
  const runId = isDeepSearch ? block.runId : "";

  const applyResumeResult = (data: {
    status?: string;
    suspendPayload?: Record<string, { phase?: string; round?: number; products?: Product[] }>;
    result?: { recommendations?: Product[] };
  }) => {
    const disc = data.suspendPayload?.["discovery"];
    if (data.status === "suspended" && disc) {
      const nextStage = disc.phase === "attribute" ? "attribute" : "pick";
      const nextRound = disc.round ?? 1;
      const nextProducts = disc.products ?? [];

      queryClient.setQueryData(
        ["chat-history", ctx.threadId],
        (old: { messages: Message[]; title?: string } | undefined) => ({
          ...old,
          messages: (old?.messages || []).map((m: Message) =>
            m.id === ctx.message.id
              ? {
                  ...m,
                  content: m.content.map((b: ContentBlock) => {
                    if (b.type === "deep_search") {
                      return { ...b, stage: nextStage, round: nextRound, products: nextProducts };
                    }
                    if (b.type === "text") {
                      return {
                        ...b,
                        text:
                          nextStage === "pick"
                            ? `Ooh, I found some great options! Tap the one that catches your eye, or hit Skip to see more.`
                            : `Love that one! What is it about this piece that stands out to you?`,
                      };
                    }
                    return b;
                  }),
                }
              : m,
          ),
        }),
      );
    } else if (data.status === "success") {
      const recs: Product[] = data.result?.recommendations ?? [];
      queryClient.setQueryData(
        ["chat-history", ctx.threadId],
        (old: { messages: Message[]; title?: string } | undefined) => ({
          ...old,
          messages: (old?.messages || []).map((m: Message) =>
            m.id === ctx.message.id
              ? {
                  ...m,
                  content: m.content.map((b: ContentBlock) => {
                    if (b.type === "deep_search") {
                      return { ...b, stage: "similar", products: recs };
                    }
                    if (b.type === "text") {
                      return {
                        ...b,
                        text: `Ta-da! 🎉 I dug up ${recs.length} pieces that I think you'll absolutely love:`,
                      };
                    }
                    return b;
                  }),
                }
              : m,
          ),
        }),
      );
      ctx.onClose();
    } else {
      ctx.onClose();
    }
  };

  const skip = async () => {
    if (!isDeepSearch || !ctx.isActive) return;
    try {
      const data = await resumeDs({ runId, resumeData: { action: "skip" } });
      applyResumeResult(data);
    } catch (err) {
      toastResumeError(err);
    }
  };

  const selectAttribute = async (attr: string) => {
    if (!isDeepSearch || !ctx.isActive) return;
    try {
      const data = await resumeDs({ runId, resumeData: { action: "attribute", attribute: attr } });
      applyResumeResult(data);
    } catch (err) {
      toastResumeError(err);
    }
  };

  const selectProduct = async (productId: number) => {
    if (!isDeepSearch || stage === "similar" || !ctx.isActive) {
      ctx.onClose();
      router.push(`/product/${productId}`);
      return;
    }
    try {
      const data = await resumeDs({
        runId,
        resumeData: { action: "select", productId: String(productId) },
      });
      applyResumeResult(data);
    } catch (err) {
      toastResumeError(err);
    }
  };

  let title = "Pick a product";
  let subtitle = "Select one you like, or Skip to see different options";
  if (!isDeepSearch) {
    title = "Search Results";
    subtitle = "Tap any product to view details";
  } else if (stage === "attribute") {
    title = "What do you like?";
    subtitle = "Tell me what to match for similar items";
  } else if (stage === "similar") {
    title = "Similar Items";
    subtitle = "Tap any product to view details";
  }

  const attributes = ["Color", "Fabric", "Fit", "Something else"];
  const isHighlighted = (id: string | number) => ctx.highlightId === String(id);

  return (
    <BottomSheetModal
      ref={sheetRef}
      index={0}
      enableDynamicSizing={false}
      snapPoints={["90%"]}
      enablePanDownToClose
      detached={isDesktop}
      bottomInset={isDesktop ? 60 : 0}
      style={isDesktop ? { marginHorizontal: Math.max(0, (windowWidth - 600) / 2) } : undefined}
      onDismiss={ctx.onClose}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.5} />
      )}
      backgroundStyle={{ backgroundColor: theme.colors.background }}
      handleIndicatorStyle={{ backgroundColor: theme.colors.muted }}
    >
      <View style={{ flex: 1 }}>
        <Box
          flexDirection="row"
          alignItems="center"
          justifyContent="space-between"
          paddingHorizontal="l"
          paddingTop="m"
          marginBottom="s"
        >
          <Box flexDirection="row" alignItems="center" gap="s">
            <Box
              backgroundColor="primary"
              width={28}
              height={28}
              borderRadius="m"
              alignItems="center"
              justifyContent="center"
            >
              <MaterialIcons name="auto-awesome" size={14} color={theme.colors.primaryForeground} />
            </Box>
            <Text variant="bodyBold">{title}</Text>
          </Box>
          <TouchableOpacity
            onPress={() => {
              sheetRef.current?.dismiss();
              ctx.onClose();
            }}
          >
            <MaterialIcons name="close" size={24} color={theme.colors.mutedForeground} />
          </TouchableOpacity>
        </Box>

        <Box paddingHorizontal="l" marginBottom="m" gap="xs">
          {isDeepSearch && stage !== "similar" && (
            <Box flexDirection="row" gap="xs" marginBottom="xs">
              {[1, 2, 3].map((step) => {
                const filled = step < round || (step === round && stage === "attribute");
                const active = step === round;
                return (
                  <Box
                    key={step}
                    height={4}
                    flex={1}
                    borderRadius="full"
                    backgroundColor={filled ? "primary" : active ? "primary" : "border"}
                    style={{ opacity: filled ? 1 : active ? 0.5 : 0.25 }}
                  />
                );
              })}
            </Box>
          )}
          <Text variant="caption" color="mutedForeground">
            {subtitle}
          </Text>
        </Box>

        {dsResuming ? (
          <Box flex={1} alignItems="center" justifyContent="center" paddingVertical="xl">
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text variant="caption" color="mutedForeground" marginTop="m">
              Working on it...
            </Text>
          </Box>
        ) : stage === "attribute" ? (
          <Box paddingHorizontal="l" paddingBottom="xl">
            {attributes.map((attr) => (
              <TouchableOpacity
                key={attr}
                onPress={() => selectAttribute(attr)}
                style={styles.attributeButton}
              >
                <Box
                  backgroundColor="card"
                  padding="m"
                  borderRadius="m"
                  marginBottom="s"
                  flexDirection="row"
                  alignItems="center"
                  justifyContent="space-between"
                >
                  <Text variant="bodyMedium">{attr}</Text>
                  <MaterialIcons
                    name="chevron-right"
                    size={20}
                    color={theme.colors.mutedForeground}
                  />
                </Box>
              </TouchableOpacity>
            ))}
          </Box>
        ) : products.length === 0 ? (
          <Box flex={1} alignItems="center" justifyContent="center" paddingVertical="xl">
            <MaterialIcons name="search-off" size={48} color={theme.colors.mutedForeground} />
            <Text variant="bodyBold" marginTop="m">
              No results found
            </Text>
            <Text variant="caption" color="mutedForeground" marginTop="s" textAlign="center">
              Try different keywords
            </Text>
          </Box>
        ) : (
          <>
            <BottomSheetScrollView
              style={styles.scrollContainer}
              contentContainerStyle={[styles.scrollContent, { paddingBottom: 40 + insets.bottom }]}
            >
              <View style={[styles.grid, { justifyContent: "space-between" }]}>
                {products.map((item) => {
                  const hl = isHighlighted(item.id);
                  return (
                    <View key={item.id} style={{ width: "48%", marginBottom: 16 }}>
                      <ProductCard
                        id={item.id.toString()}
                        image={getImageUri(item)}
                        title={item.title}
                        brand={item.brand}
                        price={item.price}
                        currency={item.currency}
                        onPress={() => selectProduct(item.id)}
                        overlay={
                          hl ? (
                            <Box
                              position="absolute"
                              backgroundColor="primary"
                              borderRadius="s"
                              paddingHorizontal="s"
                              paddingVertical="xs"
                              style={{ top: 8, left: 8 }}
                            >
                              <Text
                                variant="captionSemiBold"
                                color="primaryForeground"
                                fontSize={11}
                              >
                                Suggested
                              </Text>
                            </Box>
                          ) : undefined
                        }
                        style={
                          hl
                            ? {
                                borderWidth: 2,
                                borderColor: theme.colors.primary,
                                borderRadius: 8,
                              }
                            : undefined
                        }
                      />
                    </View>
                  );
                })}
              </View>
            </BottomSheetScrollView>
            {isDeepSearch && stage === "pick" && (
              <Box
                padding="m"
                backgroundColor="background"
                borderTopWidth={1}
                borderTopColor="border"
                style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}
              >
                <Button label="Skip" variant="outline" onPress={skip} disabled={dsResuming} block />
              </Box>
            )}
          </>
        )}
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  scrollContainer: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 40 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  attributeButton: { width: "100%" },
  footer: { paddingBottom: 40 },
});

widgetRegistry.register({
  type: "deep_search",
  renderBubble: (ctx) => {
    const block = ctx.block as Extract<typeof ctx.block, { type: "deep_search" }>;
    return (
      <Artifact
        onOpen={() => ctx.onOpen(ctx.message.id)}
        title="Deep Search Results"
        icon="auto-awesome"
        products={block.products}
      />
    );
  },
  renderModal: (ctx) => <SearchSheetModal ctx={ctx} />,
});

widgetRegistry.register({
  type: "product_list",
  renderBubble: (ctx) => {
    const block = ctx.block as Extract<typeof ctx.block, { type: "product_list" }>;
    return (
      <Artifact
        onOpen={() => ctx.onOpen(ctx.message.id)}
        title="Search Results"
        icon="shopping-bag"
        products={block.products}
      />
    );
  },
  renderModal: (ctx) => <SearchSheetModal ctx={ctx} />,
});

workflowRegistry.register({
  id: "deep_search",
  label: "Deep Search",
  icon: "auto-awesome",
  onSend: async (userMsg, threadId, user) => {
    const res = await http.post(
      `${AGENT_URL}/api/workflow/deep-search`,
      {
        threadId,
        inputData: {
          userPrompt: userMsg.content.find((b) => b.type === "text")?.text ?? "",
          currency: user?.Currency,
          gender: user?.Gender,
        },
      },
      { timeout: AGENT_WORKFLOW_TIMEOUT_MS },
    );
    const data = res.data;

    const disc = data.suspendPayload?.["discovery"];
    if (data.status !== "suspended" || disc?.phase !== "pick") {
      throw new Error("Failed to start deep search");
    }

    return {
      type: "deep_search",
      runId: data.runId,
      stage: "pick",
      round: disc.round ?? 1,
      products: disc.products ?? [],
    };
  },
});
