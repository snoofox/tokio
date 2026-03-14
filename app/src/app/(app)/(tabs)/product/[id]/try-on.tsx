import React, { useState, useMemo } from "react";
import { ScrollView, TouchableOpacity, useWindowDimensions, Alert, StyleSheet } from "react-native";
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
  const { width, height } = useWindowDimensions();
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
        <Box position="absolute" top={10} left={20} zIndex={10}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[
              styles.btn,
              {
                backgroundColor: theme.colors.card,
                borderWidth: 1.5,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <MaterialIcons name="close" size={24} color={theme.colors.foreground} />
          </TouchableOpacity>
        </Box>

        <Box flex={1} justifyContent="center" alignItems="center">
          {isGenerating ? (
            <Box alignItems="center" px="xl">
              <MaterialCommunityIcons
                name="face-recognition"
                size={64}
                color={theme.colors.primary}
                style={{ marginBottom: 24 }}
              />
              <Text variant="subheader" fontSize={24} textAlign="center">
                VIRTUAL FITTING...
              </Text>
              <Text
                variant="caption"
                color="mutedForeground"
                mt="m"
                textAlign="center"
                fontSize={12}
                letterSpacing={0.5}
              >
                AI GENERATION IN PROGRESS
              </Text>
            </Box>
          ) : (
            <Box width={width} height={height * 0.7} style={{ overflow: "hidden" }}>
              <Image
                source={{ uri: result || (params.productImage as string) }}
                style={{ width: "100%", height: "100%" }}
                contentFit="contain"
                transition={400}
              />
            </Box>
          )}
        </Box>

        {!isGenerating && (
          <Box position="absolute" right={20} top={height * 0.4} gap="m" zIndex={5}>
            <TouchableOpacity
              style={[
                styles.fab,
                {
                  backgroundColor: theme.colors.card,
                  borderWidth: 1.5,
                  borderColor: theme.colors.border,
                },
              ]}
              onPress={() => {}}
            >
              <MaterialIcons name="share" size={22} color={theme.colors.foreground} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.fab,
                {
                  backgroundColor: theme.colors.card,
                  borderWidth: 1.5,
                  borderColor: theme.colors.border,
                },
              ]}
              onPress={() => {}}
            >
              <MaterialIcons name="bookmark-border" size={22} color={theme.colors.foreground} />
            </TouchableOpacity>
          </Box>
        )}

        <Box
          backgroundColor="card"
          borderTopLeftRadius="xl"
          borderTopRightRadius="xl"
          borderTopWidth={2}
          borderColor="border"
          paddingTop="m"
          style={{ minHeight: 200, paddingBottom: insets.bottom + 10 }}
        >
          <Box
            width={40}
            height={4}
            backgroundColor="muted"
            borderRadius="full"
            alignSelf="center"
            marginBottom="l"
          />

          <Box px="l" marginBottom="m">
            <Text
              variant="caption"
              color="foreground"
              fontWeight="800"
              textTransform="uppercase"
              fontSize={11}
              letterSpacing={1}
            >
              Select Your Profile Photo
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
                <Box
                  width={80}
                  height={110}
                  borderRadius="m"
                  marginRight="m"
                  overflow="hidden"
                  backgroundColor="accent"
                  borderWidth={selected === uri ? 2.5 : 1}
                  borderColor={selected === uri ? "primary" : "muted"}
                  style={{ opacity: selected === uri ? 1 : 0.7 }}
                >
                  <Image
                    source={{ uri: uri.startsWith("http") ? uri : `${IMAGE_CDN}${uri}` }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="cover"
                  />
                </Box>
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={pick}>
              <Box
                width={80}
                height={110}
                borderRadius="m"
                justifyContent="center"
                alignItems="center"
                backgroundColor="card"
                borderWidth={1.5}
                borderColor="border"
                borderStyle="dashed"
              >
                <MaterialIcons name="add-a-photo" size={28} color={theme.colors.mutedForeground} />
              </Box>
            </TouchableOpacity>
          </ScrollView>
          <Text
            variant="caption"
            color="mutedForeground"
            fontSize={10}
            textAlign="center"
            marginTop="m"
            textTransform="uppercase"
            letterSpacing={0.5}
          >
            Virtual Fit is an AI estimation
          </Text>
        </Box>
      </Box>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  fab: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
