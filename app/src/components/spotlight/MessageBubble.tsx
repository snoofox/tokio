import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Message } from "@/types/chat";
import { IMAGE_CDN } from "@/utils/cfg";
import React, { memo } from "react";
import { Image, ViewStyle } from "react-native";
import { ProductCarousel } from "./ProductCarousel";

export const MessageBubble = memo(
  ({ item, theme }: { item: Message; theme: Theme }) => {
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

          {!isUser && item.products && item.products.length > 0 && (
            <ProductCarousel products={item.products} theme={theme} />
          )}

          {item.content && (
            <Text
              variant="body"
              color={isUser ? "primaryForeground" : "foreground"}
              lineHeight={22}
            >
              {item.content}
            </Text>
          )}
        </Box>
      </Box>
    );
  },
);
