import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Message } from "@/types/chat";
import React, { memo, useMemo } from "react";
import { ViewStyle } from "react-native";
import { Image } from "expo-image";
import Markdown from "react-native-markdown-display";
import { Artifact } from "./artifact";
import { MaterialIcons } from "@expo/vector-icons";

export const MessageBubble = memo(
  ({
    item,
    theme,
    onOpenArtifact,
  }: {
    item: Message;
    theme: Theme;
    onOpenArtifact?: (id: string) => void;
  }) => {
    const isUser = item.role === "user";

    const bubbleStyle: ViewStyle = {
      borderBottomRightRadius: isUser ? 4 : 20,
      borderBottomLeftRadius: isUser ? 20 : 4,
    };

    const mdStyles = useMemo(
      () => ({
        body: {
          color: isUser ? theme.colors.primaryForeground : theme.colors.foreground,
          fontSize: 16,
          lineHeight: 22,
        },
        paragraph: { marginTop: 0, marginBottom: 8 },
      }),
      [isUser, theme],
    );

    // Don't render an empty assistant bubble while streaming
    if (!isUser && item.content.length === 0) return null;

    // Shared product chips render above the bubble box
    const sharedProductBlocks = item.content.filter((b) => b.type === "shared_product");
    // Artifact blocks (product_list, deep_search) render above the bubble box
    const artifactBlocks = item.content.filter(
      (b) => b.type === "product_list" || b.type === "deep_search",
    );
    // Text and image blocks render inside the bubble box
    const innerBlocks = item.content.filter((b) => b.type === "text" || b.type === "image");

    return (
      <Box marginVertical="s" paddingHorizontal="m" alignItems={isUser ? "flex-end" : "flex-start"}>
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
          artifactBlocks.map((block, idx) => {
            if (block.type === "product_list") {
              return (
                <Box key={idx} marginTop="s" width="85%">
                  <Artifact
                    onOpen={() => onOpenArtifact(item.id)}
                    theme={theme}
                    title="Search Results"
                    icon="shopping-bag"
                    products={block.products}
                  />
                </Box>
              );
            }
            if (block.type === "deep_search") {
              return (
                <Box key={idx} marginTop="s" width="85%">
                  <Artifact
                    onOpen={() => onOpenArtifact(item.id)}
                    theme={theme}
                    title="Deep Search Results"
                    icon="auto-awesome"
                    products={block.products}
                  />
                </Box>
              );
            }
            return null;
          })}

        <Box
          maxWidth="85%"
          backgroundColor={isUser ? "primary" : "card"}
          borderRadius="xl"
          padding="m"
          style={bubbleStyle}
        >
          {innerBlocks.map((block, idx) => {
            if (block.type === "image") {
              return (
                <Image
                  key={idx}
                  source={{ uri: block.url }}
                  style={{ width: 200, height: 200, borderRadius: 12, marginBottom: 8 }}
                  contentFit="cover"
                  transition={300}
                />
              );
            }
            if (block.type === "text") {
              return <Markdown key={idx} style={mdStyles}>{block.text}</Markdown>;
            }
            return null;
          })}
        </Box>
      </Box>
    );
  },
);
MessageBubble.displayName = "MessageBubble";
