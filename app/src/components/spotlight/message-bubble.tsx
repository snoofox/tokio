import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Message } from "@/types/chat";
import React, { memo, useMemo } from "react";
import { ViewStyle, TouchableOpacity } from "react-native";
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

    const artifactTitle = item.deepSearchId ? "Deep Search Results" : "Search Results";
    const artifactIcon: React.ComponentProps<typeof MaterialIcons>["name"] = item.deepSearchId
      ? "auto-awesome"
      : "shopping-bag";

    // Don't render an empty assistant bubble while streaming
    if (!isUser && !item.content && !item.products?.length) return null;

    return (
      <Box marginVertical="s" paddingHorizontal="m" alignItems={isUser ? "flex-end" : "flex-start"}>
        {isUser && item.sharedProduct && (
          <Box
            marginBottom="s"
            backgroundColor="card"
            borderRadius="l"
            padding="s"
            flexDirection="row"
            alignItems="center"
            maxWidth="80%"
          >
            {item.sharedProduct.image && (
              <Image
                source={item.sharedProduct.image}
                style={{ width: 24, height: 24, borderRadius: 4, marginRight: 8 }}
                contentFit="cover"
                transition={200}
              />
            )}
            <Text variant="caption" numberOfLines={1}>
              {item.sharedProduct.title}
            </Text>
          </Box>
        )}

        <Box
          maxWidth="85%"
          backgroundColor={isUser ? "primary" : "card"}
          borderRadius="xl"
          padding="m"
          style={bubbleStyle}
        >
          {item.images?.map((img, idx) => (
            <Image
              key={idx}
              source={img}
              style={{ width: 200, height: 200, borderRadius: 12, marginBottom: 8 }}
              contentFit="cover"
              transition={300}
            />
          ))}
          {item.content ? <Markdown style={mdStyles}>{item.content}</Markdown> : null}

          {!isUser &&
            item.deepSearchId &&
            (!item.products || item.products.length === 0) &&
            onOpenArtifact && (
              <TouchableOpacity
                onPress={() => onOpenArtifact(item.deepSearchId!)}
                activeOpacity={0.8}
                style={{ marginTop: 8 }}
              >
                <Box
                  flexDirection="row"
                  alignItems="center"
                  gap="xs"
                  backgroundColor="primary"
                  paddingHorizontal="m"
                  paddingVertical="xs"
                  borderRadius="full"
                  alignSelf="flex-start"
                >
                  <MaterialIcons
                    name="grid-view"
                    size={14}
                    color={theme.colors.primaryForeground}
                  />
                  <Text
                    variant="captionBold"
                    color="primaryForeground"
                    fontSize={11}
                    style={{ textTransform: "uppercase", letterSpacing: 0.5 }}
                  >
                    Show Artifact
                  </Text>
                </Box>
              </TouchableOpacity>
            )}
        </Box>

        {!isUser && item.products && item.products.length > 0 && onOpenArtifact && (
          <Box marginTop="s" width="85%">
            <Artifact
              onOpen={() => onOpenArtifact(item.deepSearchId || item.id)}
              theme={theme}
              title={artifactTitle}
              icon={artifactIcon}
              products={item.products}
            />
          </Box>
        )}
      </Box>
    );
  },
);
MessageBubble.displayName = "MessageBubble";
