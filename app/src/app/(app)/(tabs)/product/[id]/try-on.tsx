import React, { useState, useMemo } from "react";
import { ScrollView, TouchableOpacity, Alert, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets, SafeAreaView } from "react-native-safe-area-context";
import { Box, Text } from "@/components/ui/primitives";
import { useAuth } from "@/ctx/auth";
import { IMAGE_CDN } from "@/utils/cfg";
import { Theme } from "@/theme";

export default function VisualTryOn() {
  const theme = useTheme<Theme>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ productImage?: string }>();

  const photos = useMemo(() => {
    const p = user?.Pics;
    if (!p) return [];
    if (Array.isArray(p)) return p;
    try {
      return typeof p === "string" && p.startsWith("[") ? JSON.parse(p) : [p];
    } catch {
      return [p];
    }
  }, [user?.Pics]);

  const [selected, setSelected] = useState<string | null>(photos[0] || null);
  const [isGenerating, setGenerating] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.8,
    });
    if (!res.canceled) {
      setSelected(res.assets[0].uri);
      setResult(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const generate = () => {
    if (!selected) return Alert.alert("Select photo first");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setGenerating(true);
    setTimeout(() => {
      setGenerating(false);
      setResult((params.productImage as string) || null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }, 2000);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }} edges={["top"]}>
      <Box flex={1} backgroundColor="background">
        {/* Header Area */}
        <Box
          paddingHorizontal="l"
          paddingVertical="l"
          flexDirection="row"
          justifyContent="space-between"
          alignItems="center"
          borderBottomWidth={1}
          borderColor="muted"
        >
          <TouchableOpacity
            onPress={() => router.back()}
            style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
          >
            <MaterialIcons name="arrow-back" size={24} color={theme.colors.foreground} />
            <Text variant="buttonLabel" fontSize={14} letterSpacing={0.5}>
              BACK
            </Text>
          </TouchableOpacity>

          <Box flexDirection="row" alignItems="center" gap="s">
            <MaterialIcons name="auto-fix-high" size={18} color={theme.colors.primary} />
            <Text
              variant="subheader"
              fontSize={16}
              fontWeight="800"
              letterSpacing={1}
              textTransform="uppercase"
            >
              VIRTUAL STUDIO
            </Text>
          </Box>

          <Box width={40} />
        </Box>

        {/* Studio Workspace */}
        <Box flex={1} justifyContent="center" alignItems="center" padding="m">
          {isGenerating ? (
            <Box alignItems="center" justifyContent="center">
              <Box
                width={100}
                height={100}
                borderRadius="full"
                backgroundColor="accent"
                alignItems="center"
                justifyContent="center"
                borderWidth={1.5}
                borderColor="primary"
              >
                <MaterialCommunityIcons name="auto-fix" size={48} color={theme.colors.primary} />
              </Box>
              <Text variant="subheader" mt="l" letterSpacing={2} color="primary">
                GENERATING...
              </Text>
            </Box>
          ) : (
            <Box width="100%" height="100%" padding="s">
              <Box
                flex={1}
                backgroundColor="card"
                borderRadius="l"
                borderWidth={1}
                borderColor="muted"
                overflow="hidden"
              >
                <Image
                  source={{ uri: result || (params.productImage as string) }}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="contain"
                  transition={400}
                />
              </Box>
            </Box>
          )}
        </Box>

        {/* Sidebar Actions */}
        {!isGenerating && (
          <Box position="absolute" right={25} top="35%" gap="l" zIndex={5}>
            <TouchableOpacity style={styles.actionBtn}>
              <MaterialIcons name="file-download" size={24} color="white" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionBtn}>
              <MaterialIcons name="share" size={24} color="white" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionBtn}>
              <MaterialIcons name="bookmark-border" size={24} color="white" />
            </TouchableOpacity>
          </Box>
        )}

        {/* Controls Section */}
        <Box
          backgroundColor="card"
          borderTopWidth={1}
          borderColor="muted"
          paddingTop="l"
          style={{ minHeight: 220, paddingBottom: insets.bottom + 10 }}
        >
          <Box px="l" marginBottom="l" flexDirection="row" alignItems="center" gap="s">
            <MaterialIcons name="person" size={20} color={theme.colors.mutedForeground} />
            <Text
              variant="subheader"
              color="foreground"
              fontSize={14}
              fontWeight="800"
              textTransform="uppercase"
              letterSpacing={1}
            >
              Select Your Photo
            </Text>
          </Box>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20 }}
          >
            {photos.map((uri: string, i: number) => (
              <TouchableOpacity
                key={i}
                onPress={() => {
                  setSelected(uri);
                  setResult(null);
                  generate();
                }}
                activeOpacity={0.8}
              >
                <Box position="relative" marginRight="m" marginBottom="s">
                  <Box
                    width={84}
                    height={110}
                    borderRadius="m"
                    overflow="hidden"
                    borderWidth={selected === uri ? 2 : 1}
                    borderColor={selected === uri ? "primary" : "muted"}
                    backgroundColor="muted"
                  >
                    <Image
                      source={{ uri: uri.startsWith("http") ? uri : `${IMAGE_CDN}${uri}` }}
                      style={{ width: "100%", height: "100%" }}
                      contentFit="cover"
                    />
                  </Box>
                  {selected === uri && (
                    <Box
                      position="absolute"
                      top={-6}
                      right={-6}
                      backgroundColor="primary"
                      borderRadius="full"
                      padding="xs"
                      borderWidth={2}
                      borderColor="card"
                    >
                      <MaterialIcons name="check" size={12} color="white" />
                    </Box>
                  )}
                </Box>
              </TouchableOpacity>
            ))}

            <TouchableOpacity onPress={pick}>
              <Box
                width={84}
                height={110}
                borderRadius="m"
                justifyContent="center"
                alignItems="center"
                backgroundColor="card"
                borderWidth={1.5}
                borderColor="border"
                borderStyle="dashed"
              >
                <MaterialIcons name="add-a-photo" size={32} color={theme.colors.mutedForeground} />
              </Box>
            </TouchableOpacity>
          </ScrollView>

          <Box
            px="l"
            marginTop="l"
            flexDirection="row"
            justifyContent="center"
            alignItems="center"
            gap="xs"
            style={{ opacity: 0.5 }}
          >
            <MaterialIcons name="info" size={14} color={theme.colors.mutedForeground} />
            <Text
              variant="caption"
              color="mutedForeground"
              fontSize={11}
              fontWeight="600"
              textTransform="uppercase"
              letterSpacing={0.5}
            >
              AI Generated Image • Results May Vary
            </Text>
          </Box>
        </Box>
      </Box>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  actionBtn: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: "#000",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#333",
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
});
