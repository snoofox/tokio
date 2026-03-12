import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Message } from "@/types/chat";
import { IMAGE_CDN } from "@/utils/cfg";
import React, { memo, useMemo } from "react";
import { ViewStyle } from "react-native";
import { Image } from "expo-image";
import Markdown from "react-native-markdown-display";
import { ProductCarousel } from "./product-carousel";
import { DeepSearchArtifact } from "./deep-search-artifact";

export const MessageBubble = memo(
  ({
    item,
    theme,
    onOpenDeepSearch,
  }: {
    item: Message;
    theme: Theme;
    onOpenDeepSearch?: (id: string) => void;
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
                source={`${IMAGE_CDN}${item.sharedProduct.image}`}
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
              source={img.startsWith("data:") ? img : `${IMAGE_CDN}${img}`}
              style={{ width: 200, height: 200, borderRadius: 12, marginBottom: 8 }}
              contentFit="cover"
              transition={300}
            />
          ))}
          {item.content ? <Markdown style={mdStyles}>{item.content}</Markdown> : null}
        </Box>

        {!isUser && (item.deepSearchId || item.deepSearchRunId) && onOpenDeepSearch && (
          <Box marginTop="s" width="85%">
            <DeepSearchArtifact
              onOpen={() => onOpenDeepSearch(item.deepSearchId || item.deepSearchRunId!)}
              theme={theme}
            />
          </Box>
        )}

        {!isUser && item.products && item.products.length > 0 && (
          <Box marginTop="s" width="100%">
            <ProductCarousel products={item.products} theme={theme} />
          </Box>
        )}
      </Box>
    );
  },
);
