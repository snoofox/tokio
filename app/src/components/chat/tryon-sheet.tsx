import React from "react";
import { TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import Animated, { FadeIn } from "react-native-reanimated";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { TryOnBlock } from "@/types/chat";
import { widgetRegistry } from "./registry";
import { Artifact } from "./artifact";

export type TryOnStatus =
  | { kind: "ask-photo"; photo: string | null }
  | { kind: "generating" }
  | { kind: "done"; image: string }
  | { kind: "error"; message: string; photo: string | null };

function Header({ block }: { block: TryOnBlock }) {
  const theme = useTheme<Theme>();
  const price = block.price !== undefined ? `${block.currency ?? ""} ${block.price}`.trim() : null;
  return (
    <Box flexDirection="row" alignItems="center" gap="s">
      {block.garmentImage ? (
        <Image
          source={{ uri: block.garmentImage }}
          style={{ width: 44, height: 52, borderRadius: 10 }}
          contentFit="cover"
          transition={200}
        />
      ) : (
        <Box
          width={44}
          height={52}
          borderRadius="m"
          backgroundColor="muted"
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons name="checkroom" size={20} color={theme.colors.mutedForeground} />
        </Box>
      )}
      <Box flex={1}>
        <Text
          variant="bodySemiBold"
          fontSize={14}
          lineHeight={19}
          numberOfLines={1}
          color="foreground"
        >
          {block.title ?? "Try-on"}
        </Text>
        <Text
          variant="caption"
          fontSize={12}
          color="mutedForeground"
          numberOfLines={1}
          marginTop="xs"
        >
          {[block.brand, price].filter(Boolean).join(" · ") || "Virtual try-on"}
        </Text>
      </Box>
    </Box>
  );
}

function UploadTile({ onPress }: { onPress: () => void }) {
  const theme = useTheme<Theme>();
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} testID="tryon-photo-btn">
      <Box
        height={116}
        borderRadius="m"
        borderWidth={1}
        borderColor="border"
        backgroundColor="muted"
        alignItems="center"
        justifyContent="center"
        gap="xs"
        style={styles.dashed}
      >
        <MaterialIcons name="add-a-photo" size={22} color={theme.colors.mutedForeground} />
        <Text variant="captionBold" fontSize={13} color="foreground">
          Upload your photo
        </Text>
        <Text variant="caption" fontSize={11} color="mutedForeground">
          Front-facing · natural light
        </Text>
      </Box>
    </TouchableOpacity>
  );
}

function PrimaryButton({
  label,
  onPress,
  disabled,
  testID,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID: string;
}) {
  const theme = useTheme<Theme>();
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      style={{ opacity: disabled ? 0.4 : 1 }}
      testID={testID}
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
        <MaterialIcons name="auto-fix-high" size={15} color={theme.colors.primaryForeground} />
        <Text variant="captionBold" fontSize={13} color="primaryForeground">
          {label}
        </Text>
      </Box>
    </TouchableOpacity>
  );
}

function GhostButton({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} testID={testID}>
      <Box
        borderWidth={1}
        borderColor="border"
        borderRadius="m"
        paddingVertical="s"
        alignItems="center"
      >
        <Text variant="captionBold" fontSize={13} color="foreground">
          {label}
        </Text>
      </Box>
    </TouchableOpacity>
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

  return (
    <Box
      backgroundColor="card"
      borderWidth={1}
      borderColor="border"
      borderRadius="xl"
      padding="m"
      gap="m"
      width="100%"
    >
      <Header block={block} />

      {status.kind === "ask-photo" && !status.photo && <UploadTile onPress={onPickPhoto} />}

      {status.kind === "ask-photo" && status.photo && (
        <Box gap="s">
          <Box>
            <Image
              source={{ uri: status.photo }}
              style={{ width: "100%", height: 200, borderRadius: 12 }}
              contentFit="cover"
              transition={200}
            />
            <TouchableOpacity
              onPress={onPickPhoto}
              activeOpacity={0.7}
              style={styles.changePill}
              testID="tryon-photo-btn"
            >
              <Box
                backgroundColor="foreground"
                borderRadius="full"
                paddingHorizontal="s"
                paddingVertical="xs"
              >
                <Text variant="captionBold" fontSize={11} color="background">
                  Change
                </Text>
              </Box>
            </TouchableOpacity>
          </Box>
          <PrimaryButton label="Try it on" onPress={onGenerate} testID="tryon-generate-btn" />
        </Box>
      )}

      {status.kind === "generating" && (
        <Box>
          {block.garmentImage ? (
            <Image
              source={{ uri: block.garmentImage }}
              style={{ width: "100%", height: 180, borderRadius: 12, opacity: 0.35 }}
              contentFit="cover"
              transition={200}
            />
          ) : null}
          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="center"
            gap="s"
            paddingVertical="m"
          >
            <ActivityIndicator size="small" color={theme.colors.primary} />
            <Text variant="caption" fontSize={13} color="mutedForeground">
              Creating your look…
            </Text>
          </Box>
        </Box>
      )}

      {status.kind === "done" && (
        <Animated.View entering={FadeIn.duration(300)}>
          <TouchableOpacity
            onPress={() => onExpand(status.image)}
            activeOpacity={0.9}
            testID="tryon-result-image"
          >
            <Image
              source={{ uri: status.image }}
              style={{ width: "100%", height: 320, borderRadius: 12 }}
              contentFit="cover"
              transition={350}
            />
          </TouchableOpacity>
          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="center"
            gap="xs"
            marginTop="s"
          >
            <Text variant="caption" fontSize={11} color="mutedForeground">
              Tap to expand
            </Text>
            <MaterialIcons name="open-in-full" size={11} color={theme.colors.mutedForeground} />
          </Box>
          <TouchableOpacity onPress={onPickPhoto} activeOpacity={0.7}>
            <Text
              variant="captionBold"
              fontSize={12}
              color="mutedForeground"
              textAlign="center"
              marginTop="s"
            >
              Use a different photo
            </Text>
          </TouchableOpacity>
        </Animated.View>
      )}

      {status.kind === "error" && (
        <Box gap="s">
          <Box flexDirection="row" gap="xs" alignItems="flex-start">
            <MaterialIcons
              name="info-outline"
              size={15}
              color={theme.colors.mutedForeground}
              style={{ marginTop: 1 }}
            />
            <Text variant="caption" fontSize={13} lineHeight={19} color="foreground" flex={1}>
              {status.message}
            </Text>
          </Box>
          {status.photo ? (
            <PrimaryButton label="Retry" onPress={onRetry} testID="tryon-retry-btn" />
          ) : null}
          <GhostButton label="New photo" onPress={onPickPhoto} testID="tryon-photo-btn" />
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
  dashed: { borderStyle: "dashed" },
  changePill: { position: "absolute", top: 8, right: 8 },
});
