import React from "react";
import { TouchableOpacity } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";

interface DeepSearchArtifactProps {
  onOpen: () => void;
  theme: Theme;
}

export function DeepSearchArtifact({ onOpen, theme }: DeepSearchArtifactProps) {
  return (
    <TouchableOpacity onPress={onOpen} activeOpacity={0.7}>
      <Box
        backgroundColor="card"
        borderRadius="l"
        padding="m"
        flexDirection="row"
        alignItems="center"
        gap="s"
      >
        <Box
          backgroundColor="primary"
          width={32}
          height={32}
          borderRadius="m"
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons name="auto-awesome" size={16} color={theme.colors.primaryForeground} />
        </Box>
        <Box flex={1}>
          <Text variant="caption" fontWeight="700" marginBottom="xs">
            Deep Search Results
          </Text>
          <Text variant="caption" color="mutedForeground" fontSize={11}>
            Tap to view products
          </Text>
        </Box>
        <MaterialIcons name="chevron-right" size={20} color={theme.colors.mutedForeground} />
      </Box>
    </TouchableOpacity>
  );
}
