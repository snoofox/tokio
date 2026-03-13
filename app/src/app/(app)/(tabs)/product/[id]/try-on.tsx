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
    <SafeAreaView style={{ flex: 1, backgroundColor: "black" }} edges={["top"]}>
      <Box flex={1} backgroundColor="black">
        <Box position="absolute" top={10} left={20} zIndex={10}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[styles.btn, { backgroundColor: theme.colors.card }]}
          >
            <MaterialIcons name="expand-more" size={32} color={theme.colors.foreground} />
          </TouchableOpacity>
        </Box>

        <Box flex={1} justifyContent="center" alignItems="center">
          {isGenerating ? (
            <Box alignItems="center" px="xl">
              <MaterialCommunityIcons
                name="face-recognition"
                size={80}
                color="white"
                style={{ opacity: 0.8, marginBottom: 20 }}
              />
              <Text variant="subheader" color="white" fontSize={28}>
                Almost there...
              </Text>
              <Text variant="caption" color="white" opacity={0.6} mt="m" textAlign="center">
                AI images may include mistakes.{"\n"}Fit won't be exact.
              </Text>
            </Box>
          ) : (
            <Image
              source={{ uri: result || (params.productImage as string) }}
              style={{ width, height: height * 0.7 }}
              contentFit="contain"
              transition={200}
            />
          )}
        </Box>

        {!isGenerating && (
          <Box position="absolute" right={20} top={height * 0.45} gap="l" zIndex={5}>
            <TouchableOpacity
              style={[styles.fab, { backgroundColor: theme.colors.card }]}
              onPress={() => {}}
            >
              <MaterialIcons name="share" size={24} color={theme.colors.foreground} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.fab, { backgroundColor: theme.colors.card }]}
              onPress={() => {}}
            >
              <MaterialIcons name="bookmark-border" size={24} color={theme.colors.foreground} />
            </TouchableOpacity>
          </Box>
        )}

        <Box
          backgroundColor="card"
          borderTopLeftRadius="xl"
          borderTopRightRadius="xl"
          paddingTop="m"
          style={{ minHeight: 180, paddingBottom: insets.bottom + 10 }}
        >
          <Box
            width={40}
            height={4}
            backgroundColor="muted"
            borderRadius="full"
            alignSelf="center"
            marginBottom="l"
          />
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
              >
                <Box
                  width={80}
                  height={100}
                  borderRadius="xl"
                  marginRight="m"
                  overflow="hidden"
                  backgroundColor="accent"
                  style={{ opacity: selected === uri ? 1 : 0.6 }}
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
                height={100}
                borderRadius="xl"
                justifyContent="center"
                alignItems="center"
                backgroundColor="accent"
              >
                <MaterialIcons name="add" size={32} color={theme.colors.mutedForeground} />
              </Box>
            </TouchableOpacity>
          </ScrollView>
          <Text
            variant="caption"
            color="mutedForeground"
            fontSize={10}
            textAlign="center"
            marginTop="m"
          >
            AI images may include mistakes.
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
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
});
