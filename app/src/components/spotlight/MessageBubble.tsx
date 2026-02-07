import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Message } from "@/types/chat";
import { IMAGE_CDN } from "@/utils/cfg";
import React, { memo, useMemo } from "react";
import { Image, ViewStyle, TouchableOpacity } from "react-native";
import Markdown from "react-native-markdown-display";
import { ProductCarousel } from "./ProductCarousel";
import { MaterialIcons } from "@expo/vector-icons";

export const MessageBubble = memo(
  ({ item, theme }: { item: Message; theme: Theme }) => {
    const isUser = item.role === "user";
    const bubbleStyle: ViewStyle = {
      borderBottomRightRadius: isUser ? 4 : 20,
      borderBottomLeftRadius: isUser ? 20 : 4,
    };

    const mdStyles = useMemo(
      () => ({
        body: {
          color: isUser
            ? theme.colors.primaryForeground
            : theme.colors.foreground,
          fontSize: 16,
          lineHeight: 24,
          fontWeight: "500" as const,
        },
        paragraph: {
          marginTop: 0,
          marginBottom: theme.spacing.s,
        },
        strong: {
          fontWeight: "700" as const,
        },
        em: {
          fontStyle: "italic" as const,
        },
        bullet_list: {
          marginBottom: theme.spacing.s,
        },
        ordered_list: {
          marginBottom: theme.spacing.s,
        },
        list_item: {
          marginBottom: theme.spacing.xs,
          flexDirection: "row" as const,
        },
        bullet_list_icon: {
          marginRight: theme.spacing.xs,
        },
        ordered_list_icon: {
          marginRight: theme.spacing.xs,
        },
      }),
      [isUser, theme],
    );

    return (
      <Box
        marginVertical="s"
        alignItems={isUser ? "flex-end" : "flex-start"}
        paddingHorizontal="m"
      >
        {/* Show shared product indicator for user messages */}
        {isUser && item.sharedProduct && (
          <Box
            marginBottom="s"
            maxWidth="80%"
            backgroundColor="card"
            borderRadius="l"
            padding="s"
            borderWidth={1}
            borderColor="border"
          >
            <Box flexDirection="row" alignItems="center" marginBottom="xs">
              <Box
                width={4}
                height={20}
                backgroundColor="primary"
                borderRadius="full"
                marginRight="s"
              />
              <Text variant="caption" color="primary" fontWeight="700">
                Styling this item
              </Text>
            </Box>
            <Box flexDirection="row" alignItems="center">
              {item.sharedProduct.image && (
                <Image
                  source={{ uri: `${IMAGE_CDN}${item.sharedProduct.image}` }}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 6,
                    marginRight: 8,
                  }}
                  resizeMode="cover"
                />
              )}
              <Box flex={1}>
                <Text
                  variant="caption"
                  numberOfLines={1}
                  fontWeight="600"
                >
                  {item.sharedProduct.title}
                </Text>
                <Text
                  variant="caption"
                  color="mutedForeground"
                  fontSize={11}
                >
                  {item.sharedProduct.price}
                </Text>
              </Box>
            </Box>
          </Box>
        )}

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
                uri: img.startsWith("http") || img.startsWith("data:") ? img : `${IMAGE_CDN}${img}`,
              }}
              style={{
                width: 200,
                height: 200,
                borderRadius: theme.borderRadii.l,
                marginBottom: theme.spacing.s,
              }}
              resizeMode="cover"
            />
          ))}
          {!isUser && item.products && item.products.length > 0 && (
            <ProductCarousel products={item.products} theme={theme} />
          )}
          {item.content && <Markdown style={mdStyles}>{item.content}</Markdown>}
        </Box>
      </Box>
    );
  },
);
