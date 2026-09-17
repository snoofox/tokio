import React, { useEffect } from "react";
import { TouchableOpacity, StyleSheet } from "react-native";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSpring,
  FadeIn,
  Easing,
} from "react-native-reanimated";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { TryOnBlock } from "@/types/chat";
import { widgetRegistry } from "./registry";
import { Artifact } from "./artifact";
import { Shimmer } from "@/components/ui/shimmer";

export type TryOnStatus =
  | { kind: "ask-photo"; photo: string | null }
  | { kind: "generating"; step: number }
  | { kind: "done"; image: string }
  | { kind: "error"; message: string };

export const TRYON_STEPS = [
  "Fitting the garment",
  "Blending light and fabric",
  "Adding final touches",
] as const;

function GeneratingArt({ garmentImage }: { garmentImage?: string }) {
  const theme = useTheme<Theme>();
  const pulse = useSharedValue(0);
  const drift = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
    drift.value = withRepeat(
      withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [pulse, drift]);

  const glow = useAnimatedStyle(() => ({ opacity: 0.35 + pulse.value * 0.4 }));
  const orb = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.value * 0.08 }] }));
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: drift.value * 6 - 3 }] }));

  return (
    <Box height={280} borderRadius="l" overflow="hidden" backgroundColor="muted">
      {garmentImage ? (
        <Image
          source={{ uri: garmentImage }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={300}
        />
      ) : null}
      <LinearGradient
        colors={[theme.colors.background + "E6", theme.colors.background + "B3"]}
        style={StyleSheet.absoluteFill}
      />
      <Box flex={1} alignItems="center" justifyContent="center" gap="m">
        <Animated.View style={float}>
          <Animated.View style={[styles.orb, orb, { backgroundColor: theme.colors.accent }]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.orbGlow, glow]} />
            <MaterialIcons name="auto-fix-high" size={30} color={theme.colors.primary} />
          </Animated.View>
        </Animated.View>
        <Shimmer width={150} height={12} borderRadius={6} />
        <Shimmer width={100} height={10} borderRadius={5} />
      </Box>
    </Box>
  );
}

function StepLine({ text, index, active }: { text: string; index: number; active: number }) {
  const theme = useTheme<Theme>();
  const done = index < active;
  const current = index === active;
  const dot = useSharedValue(0);

  useEffect(() => {
    dot.value = current
      ? withRepeat(withTiming(1, { duration: 700 }), -1, true)
      : withTiming(done ? 1 : 0, { duration: 200 });
  }, [current, done, dot]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: done || current ? 1 : 0.25,
    transform: [{ scale: done ? 1 : 0.8 + dot.value * 0.3 }],
  }));

  return (
    <Animated.View entering={FadeIn.delay(index * 120)} style={styles.stepRow}>
      <Animated.View
        style={[
          styles.stepDot,
          dotStyle,
          {
            backgroundColor: done
              ? theme.colors.primary
              : current
                ? theme.colors.primary + "55"
                : theme.colors.mutedForeground,
          },
        ]}
      />
      <Text
        variant="caption"
        style={{ opacity: done || current ? 1 : 0.45 }}
        color={done ? "foreground" : "mutedForeground"}
      >
        {text}
      </Text>
    </Animated.View>
  );
}

export function TryOnCard({
  block,
  status,
  onPickPhoto,
  onGenerate,
  onRetry,
  onExpand,
}: {
  block: TryOnBlock;
  status: TryOnStatus;
  onPickPhoto: () => void;
  onGenerate: () => void;
  onRetry: () => void;
  onExpand: (image: string) => void;
}) {
  const theme = useTheme<Theme>();
  const reveal = useSharedValue(status.kind === "done" ? 1 : 0);

  useEffect(() => {
    reveal.value = status.kind === "done" ? withSpring(1, { damping: 18, stiffness: 160 }) : 0;
  }, [status.kind, reveal]);

  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ scale: 0.96 + reveal.value * 0.04 }],
  }));

  const price = block.price !== undefined ? `${block.currency ?? ""} ${block.price}`.trim() : null;

  return (
    <Box backgroundColor="card" borderRadius="l" padding="m" gap="s" width="100%">
      <Box flexDirection="row" alignItems="center" gap="s">
        {block.garmentImage ? (
          <Image
            source={{ uri: block.garmentImage }}
            style={{ width: 44, height: 44, borderRadius: 8 }}
            contentFit="cover"
            transition={200}
          />
        ) : (
          <Box
            width={44}
            height={44}
            borderRadius="m"
            backgroundColor="primary"
            alignItems="center"
            justifyContent="center"
          >
            <MaterialIcons name="checkroom" size={22} color={theme.colors.primaryForeground} />
          </Box>
        )}
        <Box flex={1}>
          <Text variant="captionBold" numberOfLines={1}>
            {block.title ?? "Try-on"}
          </Text>
          <Text variant="caption" color="mutedForeground" numberOfLines={1}>
            {[block.brand, price].filter(Boolean).join(" · ") || "Virtual try-on"}
          </Text>
        </Box>
      </Box>

      {status.kind === "generating" && (
        <Animated.View entering={FadeIn.duration(250)}>
          <GeneratingArt garmentImage={block.garmentImage} />
          <Box marginTop="s" gap="xs">
            {TRYON_STEPS.map((s, i) => (
              <StepLine key={s} text={s} index={i} active={status.step} />
            ))}
          </Box>
        </Animated.View>
      )}

      {status.kind === "done" && (
        <Animated.View style={revealStyle}>
          <TouchableOpacity
            onPress={() => onExpand(status.image)}
            activeOpacity={0.85}
            testID="tryon-result-image"
          >
            <Image
              source={{ uri: status.image }}
              style={{ width: "100%", height: 280, borderRadius: 12 }}
              contentFit="cover"
              transition={350}
            />
          </TouchableOpacity>
          <Text variant="caption" color="mutedForeground" textAlign="center" marginTop="xs">
            Tap to view full screen
          </Text>
        </Animated.View>
      )}

      {status.kind === "error" && (
        <Animated.View entering={FadeIn.duration(250)}>
          <Box backgroundColor="muted" borderRadius="m" padding="m" alignItems="center" gap="xs">
            <MaterialIcons name="error-outline" size={24} color={theme.colors.destructive} />
            <Text variant="caption" textAlign="center">
              {status.message}
            </Text>
            <TouchableOpacity onPress={onRetry} testID="tryon-retry-btn">
              <Box
                backgroundColor="primary"
                borderRadius="m"
                paddingHorizontal="m"
                paddingVertical="s"
                marginTop="xs"
              >
                <Text variant="captionBold" color="primaryForeground">
                  Try again
                </Text>
              </Box>
            </TouchableOpacity>
          </Box>
        </Animated.View>
      )}

      {status.kind === "ask-photo" && (
        <Box gap="xs">
          {status.photo ? (
            <Image
              source={{ uri: status.photo }}
              style={{ width: "100%", height: 160, borderRadius: 12 }}
              contentFit="cover"
              transition={200}
            />
          ) : null}
          <Text variant="caption" color="mutedForeground" textAlign="center">
            {status.photo
              ? "Photo ready. One tap and it's on you."
              : "Upload a front-facing photo in natural light to see it on you."}
          </Text>
          <Box flexDirection="row" gap="s">
            <TouchableOpacity onPress={onPickPhoto} style={{ flex: 1 }} testID="tryon-photo-btn">
              <Box
                borderWidth={1}
                borderColor="muted"
                borderRadius="m"
                paddingVertical="s"
                alignItems="center"
                flexDirection="row"
                justifyContent="center"
                gap="xs"
              >
                <MaterialIcons name="add-a-photo" size={16} color={theme.colors.foreground} />
                <Text variant="captionBold">{status.photo ? "Change photo" : "Upload photo"}</Text>
              </Box>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onGenerate}
              disabled={!status.photo}
              style={{ flex: 1, opacity: status.photo ? 1 : 0.5 }}
              testID="tryon-generate-btn"
            >
              <Box
                backgroundColor="primary"
                borderRadius="m"
                paddingVertical="s"
                alignItems="center"
                flexDirection="row"
                justifyContent="center"
                gap="xs"
              >
                <MaterialIcons
                  name="auto-fix-high"
                  size={16}
                  color={theme.colors.primaryForeground}
                />
                <Text variant="captionBold" color="primaryForeground">
                  Try it on
                </Text>
              </Box>
            </TouchableOpacity>
          </Box>
        </Box>
      )}
    </Box>
  );
}

widgetRegistry.register({
  type: "try_on",
  renderBubble: (ctx) => {
    const block = ctx.block as TryOnBlock;
    return (
      <Artifact
        onOpen={() => ctx.onOpen(ctx.message.id)}
        title={block.title ?? "Virtual Try-On"}
        subtitle="Tap to generate your look"
        icon="checkroom"
        products={[]}
      />
    );
  },
});

const styles = StyleSheet.create({
  orb: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
  orbGlow: { borderRadius: 36, borderWidth: 1, borderColor: "rgba(255,255,255,0.25)" },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepDot: { width: 8, height: 8, borderRadius: 4 },
});
