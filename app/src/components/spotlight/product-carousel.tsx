import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Product } from "@/types/chat";
import React, { memo } from "react";
import { Pressable, ScrollView } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";

export const ProductCarousel = memo(({ products }: { products: Product[]; theme: Theme }) => {
  if (!products?.length) return null;

  return (
    <Box>
      <Text variant="caption" color="mutedForeground" marginBottom="xs" fontSize={11}>
        {products.length} {products.length === 1 ? "result" : "results"} found
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Box flexDirection="row" gap="s">
          {products.map((p) => {
            let img = null;
            try {
              if (p.images) {
                const parsed = typeof p.images === "string" ? JSON.parse(p.images) : p.images;
                img = Array.isArray(parsed) ? parsed[0] : parsed;
              }
            } catch {
              img = typeof p.images === "string" ? p.images : null;
            }

            return (
              <Pressable
                key={p.id}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push({
                    pathname: "/product/[id]",
                    params: { id: p.id.toString() },
                  });
                }}
              >
                <Box width={140} backgroundColor="background" borderRadius="l" overflow="hidden">
                  {img && (
                    <Image
                      source={img}
                      style={{ width: 140, height: 180 }}
                      contentFit="cover"
                      transition={200}
                    />
                  )}
                  <Box padding="s">
                    <Text variant="caption" fontWeight="700" numberOfLines={1} fontSize={12}>
                      ₹{p.price}
                    </Text>
                    <Text variant="caption" numberOfLines={1} fontSize={11}>
                      {p.title}
                    </Text>
                  </Box>
                </Box>
              </Pressable>
            );
          })}
        </Box>
      </ScrollView>
    </Box>
  );
});
ProductCarousel.displayName = "ProductCarousel";
