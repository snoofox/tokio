import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Product } from "@/types/chat";
import React, { memo } from "react";
import { Image, Pressable, ScrollView } from "react-native";

export const ProductCarousel = memo(
  ({ products, theme }: { products: Product[]; theme: Theme }) => {
    if (!products.length) return null;

    return (
      <Box marginBottom="m">
        <Text variant="caption" color="mutedForeground" marginBottom="s">
          {products.length} {products.length === 1 ? "result" : "results"} found
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 12 }}
        >
          {products.map((p) => {
            let img = null;
            try {
              if (p.images) {
                const parsed = typeof p.images === 'string' ? JSON.parse(p.images) : p.images;
                img = Array.isArray(parsed) ? parsed[0] : parsed;
              }
            } catch (e) {
              // If parsing fails, try to use images directly if it's already a string
              img = typeof p.images === 'string' ? p.images : null;
            }

            return (
              <Pressable key={p.id}>
                <Box
                  width={160}
                  backgroundColor="background"
                  borderRadius="l"
                  borderWidth={1}
                  borderColor="border"
                  overflow="hidden"
                >
                  {img && (
                    <Image
                      source={{ uri: img }}
                      style={{ width: 160, height: 200 }}
                      resizeMode="cover"
                    />
                  )}
                  <Box padding="s" gap="xs">
                    <Text
                      variant="caption"
                      fontWeight="700"
                      numberOfLines={2}
                      lineHeight={16}
                    >
                      {p.title}
                    </Text>
                    <Text
                      variant="caption"
                      color="mutedForeground"
                      fontSize={11}
                    >
                      {p.brand}
                    </Text>
                    <Box
                      flexDirection="row"
                      justifyContent="space-between"
                      alignItems="center"
                    >
                      <Text variant="caption" color="primary" fontWeight="700">
                        ₹{p.price}
                      </Text>
                      {p.fit && (
                        <Box
                          backgroundColor="muted"
                          paddingHorizontal="xs"
                          paddingVertical="xs"
                          borderRadius="s"
                        >
                          <Text
                            variant="caption"
                            color="mutedForeground"
                            fontSize={10}
                          >
                            {p.fit}
                          </Text>
                        </Box>
                      )}
                    </Box>
                  </Box>
                </Box>
              </Pressable>
            );
          })}
        </ScrollView>
      </Box>
    );
  },
);
