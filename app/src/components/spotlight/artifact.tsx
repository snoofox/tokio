import React from "react";
import { TouchableOpacity, Image, useWindowDimensions } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { Product } from "@/types/chat";
import { IMAGE_CDN } from "@/utils/cfg";

interface ArtifactProps {
  onOpen: () => void;
  theme: Theme;
  products?: Product[];
  title?: string;
  subtitle?: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
}

const THUMB = 38;
const OVERLAP = 12;

function imageUri(item: Product): string | null {
  if (!item.images) return null;
  try {
    const parsed = typeof item.images === "string" ? JSON.parse(item.images) : item.images;
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    if (typeof first === "string") return first.startsWith("http") ? first : `${IMAGE_CDN}${first}`;
  } catch {
    if (typeof item.images === "string")
      return item.images.startsWith("http") ? item.images : `${IMAGE_CDN}${item.images}`;
  }
  return null;
}

export function Artifact({
  onOpen,
  theme,
  products = [],
  title = "Search Results",
  subtitle = "Tap to view products",
  icon = "auto-awesome",
}: ArtifactProps) {
  const { width } = useWindowDimensions();
  const max = width >= 768 ? 5 : 4;
  const shown = products.slice(0, max);
  const overflow = products.length - shown.length;
  const stackWidth =
    shown.length > 0
      ? THUMB + (shown.length - 1) * (THUMB - OVERLAP) + (overflow > 0 ? THUMB - OVERLAP : 0)
      : 0;

  return (
    <TouchableOpacity onPress={onOpen} activeOpacity={0.7}>
      <Box
        backgroundColor="card"
        borderRadius="l"
        padding="m"
        flexDirection="row"
        alignItems="center"
        gap="m"
      >
        <Box
          backgroundColor="primary"
          width={40}
          height={40}
          borderRadius="m"
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons name={icon} size={20} color={theme.colors.primaryForeground} />
        </Box>

        <Box flex={1}>
          <Box
            flexDirection="row"
            alignItems="center"
            justifyContent="space-between"
            marginBottom="xs"
          >
            <Box>
              <Text variant="caption" fontWeight="700">
                {title}
              </Text>
              <Text variant="caption" color="mutedForeground" fontSize={11}>
                {products.length} {products.length === 1 ? "product" : "products"} • {subtitle}
              </Text>
            </Box>
            <MaterialIcons name="chevron-right" size={20} color={theme.colors.mutedForeground} />
          </Box>

          {shown.length > 0 && (
            <Box flexDirection="row" marginTop="s" height={THUMB} width={stackWidth}>
              {shown.map((p, i) => {
                const uri = imageUri(p);
                return (
                  <Box
                    key={i}
                    position="absolute"
                    left={i * (THUMB - OVERLAP)}
                    width={THUMB}
                    height={THUMB}
                    borderRadius="full"
                    backgroundColor="muted"
                    overflow="hidden"
                    borderWidth={1}
                    borderColor="muted"
                    style={{ zIndex: i }}
                  >
                    {uri ? (
                      <Image source={{ uri }} style={{ width: "100%", height: "100%" }} />
                    ) : (
                      <Box flex={1} alignItems="center" justifyContent="center">
                        <MaterialIcons
                          name="image"
                          size={14}
                          color={theme.colors.mutedForeground}
                        />
                      </Box>
                    )}
                  </Box>
                );
              })}

              {overflow > 0 && (
                <Box
                  position="absolute"
                  left={shown.length * (THUMB - OVERLAP)}
                  width={THUMB}
                  height={THUMB}
                  borderRadius="full"
                  backgroundColor="muted"
                  alignItems="center"
                  justifyContent="center"
                  borderWidth={1}
                  borderColor="muted"
                  style={{ zIndex: shown.length }}
                >
                  <Text variant="caption" fontSize={10} color="mutedForeground" fontWeight="700">
                    +{overflow}
                  </Text>
                </Box>
              )}
            </Box>
          )}
        </Box>
      </Box>
    </TouchableOpacity>
  );
}
