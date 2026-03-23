import React, { useState, useMemo } from "react";
import { ScrollView, TouchableOpacity, Platform, StyleSheet, Image } from "react-native";
import { showAlert } from "@/components/ui/alert";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons, FontAwesome5 } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { Theme } from "@/theme";
import { Box, Text } from "@/components/ui/primitives";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useAuth, User, AuthResult } from "@/ctx/auth";
import { router } from "expo-router";
import { useRegions } from "@/hooks/use-regions";
import PersonalInfoSkeleton from "@/components/skeletons/personal-skeleton";
import { Region } from "@/types/api";
import { BASE_URL } from "@/utils/cfg";
import { getAuthHeaders } from "@/utils/http";
import { DesktopContainer } from "@/components/desktop-container";
import { ScreenHeader } from "@/components/screen-header";

interface PersonalInfoFormProps {
  user: User;
  regions: Region[];
  updateProfile: (data: {
    Name?: string;
    Age?: number;
    Gender?: string;
    Region?: string;
    Avatar?: string;
    Pics?: string[] | string;
  }) => Promise<AuthResult>;
  theme: Theme;
}

function GenderOption({
  isSelected,
  onPress,
  icon,
}: {
  value: string;
  isSelected: boolean;
  onPress: () => void;
  icon: string;
}) {
  const theme = useTheme<Theme>();

  return (
    <TouchableOpacity
      onPress={() => {
        onPress();
      }}
      style={{ flex: 1 }}
    >
      <Box position="relative" marginBottom="s" marginRight="s">
        {/* Shadow Layer */}
        <Box
          position="absolute"
          top={4}
          left={4}
          right={-4}
          bottom={-4}
          backgroundColor={isSelected ? "primary" : "shadow"}
          borderRadius="m"
          style={{ opacity: isSelected ? 0.3 : 1 }}
        />
        {/* Content Layer */}
        <Box
          paddingVertical="l"
          paddingHorizontal="m"
          borderRadius="m"
          borderWidth={isSelected ? 0 : 1}
          borderColor={isSelected ? "transparent" : "muted"}
          backgroundColor={isSelected ? "primary" : "card"}
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons
            name={icon as React.ComponentProps<typeof MaterialIcons>["name"]}
            size={28}
            color={isSelected ? theme.colors.primaryForeground : theme.colors.foreground}
          />
        </Box>
      </Box>
    </TouchableOpacity>
  );
}

function PersonalInfoForm({ user, regions, updateProfile, theme }: PersonalInfoFormProps) {
  const [name, setName] = useState(user.Name || "");
  const [age, setAge] = useState(user.Age?.toString() || "");
  const [gender, setGender] = useState(user.Gender || "");
  const [region, setRegion] = useState(user.Region || "");
  const [loading, setLoading] = useState(false);
  const [currentAvatar, setCurrentAvatar] = useState(user.Avatar || "");

  const initialPics = useMemo(() => {
    if (!user.Pics) return [];
    if (Array.isArray(user.Pics)) return user.Pics;
    if (typeof user.Pics === "string") return [user.Pics];
    return [];
  }, [user.Pics]);

  const [pics, setPics] = useState<string[]>(initialPics);

  const profilePic = useMemo(() => {
    if (!currentAvatar) return null;
    if (currentAvatar.startsWith("http") || currentAvatar.startsWith("data:")) return currentAvatar;
    return `${BASE_URL}${currentAvatar}`;
  }, [currentAvatar]);

  const handleUpdate = async () => {
    if (!name.trim()) {
      showAlert("Error", "Name cannot be empty");
      return;
    }

    const ageNum = parseInt(age, 10);
    if (isNaN(ageNum) || ageNum < 13) {
      showAlert("Error", "You must be at least 13 years old");
      return;
    }

    setLoading(true);
    const result = await updateProfile({
      Name: name,
      Age: ageNum,
      Gender: gender,
      Region: region,
      Avatar: currentAvatar,
      Pics: pics,
    });
    setLoading(false);

    if (result.ok) {
      showAlert("Success", "Profile updated successfully", [
        {
          text: "OK",
          onPress: () => router.back(),
        },
      ]);
    } else {
      showAlert("Error", result.error || "Failed to update profile");
    }
  };

  const uploadImage = async (uri: string) => {
    try {
      const fd = new FormData();
      if (Platform.OS === "web") {
        const blob = await fetch(uri).then((r) => r.blob());
        fd.append("image", blob, blob.type === "image/png" ? "photo.png" : "photo.jpg");
      } else {
        fd.append("image", {
          uri,
          name: uri.split("/").pop() ?? "photo.jpg",
          type: "image/jpeg",
        } as unknown as Blob);
      }

      const authHeaders = await getAuthHeaders();
      const resp = await fetch(`${BASE_URL}/auth/upload`, {
        method: "POST",
        headers: authHeaders,
        body: fd,
      });

      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.error ?? `${resp.status}`);
      }
      const { path } = await resp.json();
      return path;
    } catch (err) {
      showAlert("Error", err instanceof Error ? err.message : "Failed to upload image");
      return null;
    }
  };

  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      showAlert("Permission needed", "Please allow access to your photo library.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]?.uri) {
      setLoading(true);
      const path = await uploadImage(result.assets[0].uri);
      if (path) setCurrentAvatar(path);
      setLoading(false);
    }
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      showAlert("Permission needed", "Please allow access to your photo library.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]?.uri) {
      setLoading(true);
      const path = await uploadImage(result.assets[0].uri);
      if (path) setPics((prev) => [...prev, path]);
      setLoading(false);
    }
  };

  const removeImage = (pic: string) => {
    setPics((prev) => prev.filter((p) => p !== pic));
  };

  const getFullImageUrl = (pic: string) => {
    if (pic.startsWith("http") || pic.startsWith("data:")) return pic;
    return `${BASE_URL}${pic}`;
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "padding"}
      style={{ flex: 1 }}
      keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}
    >
      <ScrollView
        contentContainerStyle={{
          padding: theme.spacing.m,
          paddingBottom: theme.spacing.xxl,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Section */}
        <Box marginBottom="xl" alignItems="center">
          <Box position="relative">
            <Box
              width={120}
              height={120}
              borderRadius="full"
              backgroundColor="accent"
              alignItems="center"
              justifyContent="center"
              overflow="hidden"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 4,
                elevation: 1,
              }}
            >
              {profilePic ? (
                <Image
                  source={{ uri: profilePic }}
                  style={{ width: "100%", height: "100%" }}
                  resizeMode="cover"
                />
              ) : (
                <FontAwesome5 name="user-astronaut" size={50} color={theme.colors.primary} />
              )}
            </Box>
            <TouchableOpacity style={styles.editBadge} activeOpacity={0.8} onPress={pickAvatar}>
              <Box
                backgroundColor="secondary"
                width={40}
                height={40}
                borderRadius="full"
                borderWidth={1}
                borderColor="muted"
                alignItems="center"
                justifyContent="center"
              >
                <MaterialIcons name="camera-alt" size={20} color="black" />
              </Box>
            </TouchableOpacity>
          </Box>

          <Box marginTop="l" alignItems="center">
            <Text variant="subheader" style={{ fontSize: 28 }}>
              {user.Name || "Your Profile"}
            </Text>
          </Box>
        </Box>

        {/* Form Sections */}
        <Box gap="l">
          <Box>
            <Box flexDirection="row" alignItems="center" marginBottom="m" gap="s">
              <Box
                backgroundColor="blue"
                width={12}
                height={12}
                borderRadius="none"
                style={{ transform: [{ rotate: "45deg" }] }}
              />
              <Text
                variant="captionExtraBold"
                color="foreground"
                style={{ letterSpacing: 1, textTransform: "uppercase" }}
              >
                Reference Photos
              </Text>
            </Box>

            <Box
              padding="l"
              borderRadius="m"
              backgroundColor="card"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 4,
                elevation: 1,
              }}
            >
              <Box flexDirection="row" flexWrap="wrap" gap="m">
                {pics.map((pic) => (
                  <Box
                    key={pic}
                    position="relative"
                    width={80}
                    height={80}
                    marginBottom="s"
                    marginRight="s"
                  >
                    <Box
                      width={80}
                      height={80}
                      borderRadius="m"
                      overflow="hidden"
                      backgroundColor="card"
                    >
                      <Image
                        source={{ uri: getFullImageUrl(pic) }}
                        style={{ width: "100%", height: "100%" }}
                        resizeMode="cover"
                      />
                    </Box>
                    <TouchableOpacity
                      onPress={() => removeImage(pic)}
                      style={styles.removeImageBadge}
                    >
                      <Box
                        backgroundColor="destructive"
                        width={24}
                        height={24}
                        borderRadius="full"
                        alignItems="center"
                        justifyContent="center"
                      >
                        <MaterialIcons name="close" size={14} color="white" />
                      </Box>
                    </TouchableOpacity>
                  </Box>
                ))}

                <TouchableOpacity onPress={pickImage}>
                  <Box width={80} height={80} marginBottom="s" marginRight="s">
                    <Box
                      width={80}
                      height={80}
                      borderRadius="m"
                      borderWidth={1}
                      borderColor="muted"
                      borderStyle="dashed"
                      backgroundColor="muted"
                      alignItems="center"
                      justifyContent="center"
                    >
                      <MaterialIcons
                        name="add-a-photo"
                        size={24}
                        color={theme.colors.mutedForeground}
                      />
                    </Box>
                  </Box>
                </TouchableOpacity>
              </Box>
              <Text
                variant="caption"
                color="mutedForeground"
                marginTop="m"
                style={{ fontSize: 12 }}
              >
                These photos help Tokio understand your style and body type for better
                recommendations.
              </Text>
            </Box>
          </Box>

          {/* Basic Info Section */}
          <Box>
            <Box flexDirection="row" alignItems="center" marginBottom="m" gap="s">
              <Box
                backgroundColor="primary"
                width={12}
                height={12}
                borderRadius="none"
                style={{ transform: [{ rotate: "45deg" }] }}
              />
              <Text
                variant="captionExtraBold"
                color="foreground"
                style={{ letterSpacing: 1, textTransform: "uppercase" }}
              >
                Basic Details
              </Text>
            </Box>

            <Box
              padding="l"
              borderRadius="m"
              backgroundColor="card"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 4,
                elevation: 1,
              }}
            >
              <Input
                label="DISPLAY NAME"
                value={name}
                onChangeText={setName}
                placeholder="How should we call you?"
                marginBottom="l"
              />

              <Input
                label="AGE"
                value={age}
                onChangeText={setAge}
                keyboardType="numeric"
                placeholder="Your age"
                marginBottom="l"
              />

              <Box marginBottom="m">
                <Text
                  variant="bodyExtraBold"
                  marginBottom="m"
                  style={{ fontSize: 14, color: theme.colors.mutedForeground }}
                >
                  GENDER
                </Text>
                <Box flexDirection="row" gap="m">
                  <GenderOption
                    value="male"
                    icon="male"
                    isSelected={gender === "male"}
                    onPress={() => setGender("male")}
                  />
                  <GenderOption
                    value="female"
                    icon="female"
                    isSelected={gender === "female"}
                    onPress={() => setGender("female")}
                  />
                  <GenderOption
                    value="other"
                    icon="person-outline"
                    isSelected={gender === "other"}
                    onPress={() => setGender("other")}
                  />
                </Box>
              </Box>
            </Box>
          </Box>

          {/* Location & Region Section */}
          <Box>
            <Box flexDirection="row" alignItems="center" marginBottom="m" gap="s">
              <Box
                backgroundColor="secondary"
                width={12}
                height={12}
                borderRadius="none"
                style={{ transform: [{ rotate: "45deg" }] }}
              />
              <Text
                variant="captionExtraBold"
                color="foreground"
                style={{ letterSpacing: 1, textTransform: "uppercase" }}
              >
                Location & Region
              </Text>
            </Box>

            <Box
              padding="l"
              borderRadius="m"
              backgroundColor="card"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 4,
                elevation: 1,
              }}
            >
              <Select
                label="CURRENCY / REGION"
                value={region}
                onValueChange={setRegion}
                options={regions.map((r) => ({ label: r.Code, value: r.Code }))}
                placeholder="Select your region"
                marginBottom="s"
              />
              <Text variant="caption" color="mutedForeground" fontStyle="italic">
                Your feed will be personalized based on this region.
              </Text>
            </Box>
          </Box>

          {/* Locked Account Info Section */}
          <Box>
            <Box flexDirection="row" alignItems="center" marginBottom="m" gap="s">
              <Box
                backgroundColor="mutedForeground"
                width={12}
                height={12}
                borderRadius="none"
                style={{ transform: [{ rotate: "45deg" }] }}
              />
              <Text
                variant="captionExtraBold"
                color="mutedForeground"
                style={{ letterSpacing: 1, textTransform: "uppercase" }}
              >
                Account Information
              </Text>
            </Box>

            <Box
              padding="l"
              borderRadius="m"
              backgroundColor="muted"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 4,
                elevation: 1,
              }}
            >
              <Box marginBottom="s">
                <Text
                  variant="bodyExtraBold"
                  marginBottom="s"
                  style={{ fontSize: 14, color: theme.colors.mutedForeground }}
                >
                  EMAIL ADDRESS
                </Text>
                <Box
                  borderRadius="m"
                  backgroundColor="input"
                  paddingHorizontal="m"
                  height={52}
                  justifyContent="center"
                  style={{ opacity: 0.7 }}
                >
                  <Box flexDirection="row" alignItems="center" gap="s">
                    <MaterialIcons name="lock" size={16} color={theme.colors.mutedForeground} />
                    <Text variant="bodySemiBold" color="mutedForeground">
                      {user.Email}
                    </Text>
                  </Box>
                </Box>
                <Text
                  variant="caption"
                  color="mutedForeground"
                  marginTop="s"
                  style={{ fontSize: 12 }}
                >
                  Email is linked to your login provider and cannot be changed.
                </Text>
              </Box>
            </Box>
          </Box>

          <Box marginTop="m" gap="m">
            <Button
              label="UPDATE PROFILE"
              onPress={handleUpdate}
              isLoading={loading}
              disabled={loading}
              block
            />
            <Button
              label="DISCARD CHANGES"
              variant="ghost"
              onPress={() => router.back()}
              disabled={loading}
              block
              marginTop="s"
            />
          </Box>
        </Box>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  editBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    zIndex: 10,
  },
  removeImageBadge: {
    position: "absolute",
    top: -8,
    right: -8,
    zIndex: 20,
  },
});

export default function PersonalInfoScreen() {
  const theme = useTheme<Theme>();
  const { user, updateProfile } = useAuth();
  const { regions } = useRegions();

  if (!user) {
    return <PersonalInfoSkeleton />;
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "bottom"]}
    >
      <Box flex={1} backgroundColor="background">
        <DesktopContainer maxWidth={600}>
          <ScreenHeader showBackButton />
          <PersonalInfoForm
            user={user}
            regions={regions}
            updateProfile={updateProfile}
            theme={theme}
            key={user.ID}
          />
        </DesktopContainer>
      </Box>
    </SafeAreaView>
  );
}
