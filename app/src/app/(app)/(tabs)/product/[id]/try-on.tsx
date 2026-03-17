import React, { useState } from "react";
import { ScrollView, TouchableOpacity, Alert, StyleSheet, Platform } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets, SafeAreaView } from "react-native-safe-area-context";
import { AxiosError } from "axios";
import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import http from "@/utils/http";
import { Paywall } from "@/components/ui/paywall";

export default function VisualTryOn() {
  const theme = useTheme<Theme>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ productImage?: string }>();

  const [selected, setSelected] = useState<string | null>(null);
  const [isGenerating, setGenerating] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);

  const pick = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow photo access to select your image.");
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.8,
    });

    if (!res.canceled && res.assets[0]) {
      setSelected(res.assets[0].uri);
      setResult(null);
    }
  };

  const generate = async () => {
    if (!selected) return Alert.alert("Select photo first");
    const productImage = params.productImage as string | undefined;
    if (!productImage) return Alert.alert("No product image");

    setGenerating(true);

    try {
      const formData = new FormData();

      if (Platform.OS === "web") {
        const userResp = await fetch(selected);
        const userBlob = await userResp.blob();
        const userExt = userBlob.type === "image/png" ? ".png" : ".jpg";
        formData.append("user_image", userBlob, `user${userExt}`);
      } else {
        const userName = selected.split("/").pop() || "user.jpg";
        formData.append("user_image", {
          uri: selected,
          name: userName.match(/\.(jpg|jpeg|png|webp)$/i) ? userName : `${userName}.jpg`,
          type: "image/jpeg",
        } as unknown as Blob);
      }

      formData.append("product_image_url", productImage);
      formData.append("width", "512");
      formData.append("height", "512");

      const res = await http.post("/api/tryon", formData, {
        timeout: 120000,
      });

      setResult(`data:image/png;base64,${res.data.image}`);
      if (typeof res.data.remaining === "number") {
        setRemaining(res.data.remaining);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      if (err instanceof AxiosError) {
        const status = err.response?.status;
        if (status === 429) {
          setShowPaywall(true);
        } else {
          Alert.alert("Try-On Failed", err.response?.data?.error || "Something went wrong");
        }
      } else {
        Alert.alert("Try-On Failed", "Network error. Please try again.");
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }} edges={["top"]}>
      <Box flex={1} backgroundColor="background">
        {/* Header */}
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
          <Box
            px="l"
            marginBottom="l"
            flexDirection="row"
            alignItems="center"
            justifyContent="space-between"
          >
            <Box flexDirection="row" alignItems="center" gap="s">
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
            {remaining !== null && (
              <Text variant="caption" color="mutedForeground" fontSize={11}>
                {remaining} remaining
              </Text>
            )}
          </Box>

          {/* Selected photo preview + pick button */}
          <Box px="l" flexDirection="row" alignItems="center" gap="m">
            {selected && (
              <Box
                width={84}
                height={110}
                borderRadius="m"
                overflow="hidden"
                borderWidth={2}
                borderColor="primary"
              >
                <Image
                  source={{ uri: selected }}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                />
              </Box>
            )}

            <TouchableOpacity onPress={pick} activeOpacity={0.7}>
              <Box
                width={84}
                height={110}
                borderRadius="m"
                justifyContent="center"
                alignItems="center"
                backgroundColor="card"
                borderWidth={1}
                borderColor="muted"
                borderStyle="dashed"
              >
                <MaterialIcons name="add-a-photo" size={32} color={theme.colors.mutedForeground} />
              </Box>
            </TouchableOpacity>
          </Box>

          {/* Generate Button */}
          <Box px="l" marginTop="m">
            <TouchableOpacity
              onPress={generate}
              disabled={isGenerating || !selected}
              activeOpacity={0.7}
              style={{
                backgroundColor:
                  isGenerating || !selected ? theme.colors.muted : theme.colors.primary,
                borderRadius: 12,
                paddingVertical: 14,
                alignItems: "center",
                opacity: isGenerating || !selected ? 0.6 : 1,
              }}
            >
              <Text
                variant="subheader"
                color="background"
                fontSize={14}
                fontWeight="800"
                letterSpacing={1}
              >
                {isGenerating ? "GENERATING..." : "TRY ON"}
              </Text>
            </TouchableOpacity>
          </Box>

          <Box
            px="l"
            marginTop="m"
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

        <Paywall
          isVisible={showPaywall}
          onClose={() => setShowPaywall(false)}
          title="Try-On Limit Reached"
          description="You've used all your daily try-ons. Upgrade to Tokio Pro for unlimited virtual try-ons, or wait until tomorrow."
        />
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
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
  },
});
