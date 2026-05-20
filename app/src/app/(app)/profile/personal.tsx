import React, { useState } from "react";
import { ScrollView, TouchableOpacity, Platform, StyleSheet, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useTheme } from "@shopify/restyle";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { z } from "zod";
import { Theme } from "@/theme";
import { Box, Text } from "@/components/ui/primitives";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { User } from "@/ctx/auth";
import { router } from "expo-router";
import { useRegions } from "@/hooks/use-regions";
import { DesktopContainer } from "@/components/ui/container";
import { useQuery, useMutation } from "@tanstack/react-query";
import { QueryError } from "@/types/api";
import { Shimmer } from "@/components/ui/shimmer";
import { AxiosError, isAxiosError } from "axios";
import { authStorage } from "@/utils/storage";
import { NetworkError, ServerError, UnexpectedError } from "@/components/errors";
import { ScreenHeader } from "@/components/ui/header";
import { Avatar } from "@/components/ui/avatar";
import { toast } from "@/lib/toast";
import http from "@/utils/http";

const profileSchema = z.object({
  Name: z.string().min(1, "Name cannot be empty"),
  Age: z.number().int().min(13, "You must be at least 13"),
  Gender: z.enum(["male", "female", "other"]),
  Region: z.string().min(1, "Region is required"),
});

type FieldErrors = Partial<Record<"Name" | "Age" | "Gender" | "Region", string>>;
type UploadResponse = { path: string };
type UploadError = { type: "server"; message: string } | { type: "network" };
type UpdateError =
  | { type: "validation"; fields: FieldErrors }
  | { type: "server"; message: string }
  | { type: "network" };

function Skeleton() {
  const theme = useTheme<Theme>();
  return (
    <Box flex={1} backgroundColor="background" testID="personal-info-skeleton">
      <ScrollView contentContainerStyle={{ padding: theme.spacing.m }}>
        <Box alignItems="center" marginBottom="l">
          <Shimmer width={100} height={100} borderRadius={50} />
          <Shimmer height={24} width={120} style={{ marginTop: 16 }} />
          <Shimmer height={16} width={160} style={{ marginTop: 8 }} />
        </Box>
        <Box borderRadius="m" padding="l" backgroundColor="card">
          <Shimmer height={20} width={150} style={{ marginBottom: 24 }} />
          {[1, 2, 3].map((i) => (
            <Box key={i} marginBottom="m">
              <Shimmer height={16} width={80} style={{ marginBottom: 8 }} />
              <Shimmer height={52} width="100%" />
            </Box>
          ))}
          <Shimmer height={16} width={60} style={{ marginBottom: 8 }} />
          <Box flexDirection="row" gap="s" marginBottom="m">
            {[1, 2, 3].map((i) => (
              <Shimmer key={i} style={{ flex: 1 }} height={52} />
            ))}
          </Box>
          <Shimmer height={16} width={70} style={{ marginBottom: 8 }} />
          <Shimmer height={52} width="100%" style={{ marginBottom: 24 }} />
          <Shimmer height={48} width="100%" />
        </Box>
      </ScrollView>
    </Box>
  );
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
    <TouchableOpacity onPress={onPress} style={{ flex: 1 }}>
      <Box position="relative" marginBottom="s" marginRight="s">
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

export default function Personal() {
  const theme = useTheme<Theme>();
  const { regions } = useRegions();

  const {
    data: user,
    isPending,
    isSuccess,
    refetch,
    error,
  } = useQuery<User, QueryError>({
    queryKey: ["/auth/me"],
  });

  const [name, setName] = useState(user?.Name ?? "");
  const [age, setAge] = useState(user?.Age?.toString() ?? "");
  const [gender, setGender] = useState(user?.Gender ?? "");
  const [region, setRegion] = useState(user?.Region ?? "");
  const [avatar, setAvatar] = useState(user?.Avatar ?? "");
  const [pics, setPics] = useState<string[]>(() => {
    if (!user?.Pics) return [];
    if (Array.isArray(user.Pics)) return user.Pics;
    if (typeof user.Pics === "string") return [user.Pics];
    return [];
  });

  const {
    mutate: updateProfile,
    isPending: isUpdating,
    error: updateError,
  } = useMutation<User, UpdateError, Partial<User>>({
    mutationFn: async (payload: Partial<User>) => {
      try {
        const parsed = profileSchema.safeParse({
          Name: payload.Name,
          Age: payload.Age,
          Gender: payload.Gender,
          Region: payload.Region,
        });
        if (!parsed.success) {
          const fields: FieldErrors = {};
          for (const issue of parsed.error.issues) {
            const key = issue.path[0] as keyof FieldErrors;
            fields[key] = issue.message;
          }
          throw { type: "validation", fields } satisfies UpdateError;
        }
        const res = await http.put("/auth/me", payload);
        return res.data as User;
      } catch (err: unknown) {
        if (isAxiosError(err) && !err.response) {
          throw { type: "network" } satisfies UpdateError;
        }

        const axiosErr = err as AxiosError<{ error: string }>;
        const msg = axiosErr.response?.data?.error || "Something went wrong";
        throw { type: "server", message: msg } satisfies UpdateError;
      }
    },
    onSuccess: async (updated) => {
      await authStorage.setUser(updated);
      refetch();
      toast.success("Profile updated", {
        action: { label: "OK", onClick: () => router.back() },
      });
    },
  });

  const { mutate: uploadImage, isPending: isUploading } = useMutation<
    UploadResponse,
    UploadError,
    string
  >({
    mutationFn: async (uri: string) => {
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
        const { data } = await http.post<UploadResponse>("/auth/upload", fd, {
          skipAuth: true,
        });
        return data;
      } catch (err) {
        if (isAxiosError(err) && !err.response) throw { type: "network" } satisfies UploadError;
        throw {
          type: "server",
          message: err instanceof Error ? err.message : "Upload failed",
        } satisfies UploadError;
      }
    },
    onError: (err) => {
      toast.error(err.type === "network" ? "Network error" : err.message);
    },
  });

  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      toast.error("Please allow access to your photo library.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      uploadImage(result.assets[0].uri, { onSuccess: ({ path }) => setAvatar(path) });
    }
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      toast.error("Please allow access to your photo library.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      uploadImage(result.assets[0].uri, {
        onSuccess: ({ path }) => setPics((prev) => [...prev, path]),
      });
    }
  };

  const handleSubmit = () => {
    updateProfile({
      Name: name,
      Age: parseInt(age, 10),
      Gender: gender,
      Region: region,
      Avatar: avatar,
      Pics: pics,
    });
  };

  const busy = isUpdating || isUploading;

  if (isPending) return <Skeleton />;
  if (error?.type === "network") return <NetworkError onRetry={refetch} />;
  if (error?.type === "server") return <ServerError onRetry={refetch} />;
  if (!isSuccess) return <UnexpectedError onRetry={refetch} />;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "bottom"]}
    >
      <Box flex={1} backgroundColor="background">
        <DesktopContainer maxWidth={600}>
          <ScreenHeader showBackButton />
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "padding"}
            style={{ flex: 1 }}
            keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}
          >
            <ScrollView
              contentContainerStyle={{ padding: theme.spacing.m, paddingBottom: theme.spacing.xxl }}
              showsVerticalScrollIndicator={false}
            >
              {/* Avatar */}
              <Box marginBottom="xl" alignItems="center">
                <Box position="relative">
                  {user.Avatar ? (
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
                      <Image
                        source={{ uri: user.Avatar }}
                        style={{ width: "100%", height: "100%" }}
                        resizeMode="cover"
                      />
                    </Box>
                  ) : (
                    <Avatar name={user?.Name || "Anon"} size={100} />
                  )}
                  <TouchableOpacity
                    style={styles.editBadge}
                    activeOpacity={0.8}
                    onPress={pickAvatar}
                  >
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

              <Box gap="l">
                {/* Reference Photos */}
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
                              source={{ uri: pic }}
                              style={{ width: "100%", height: "100%" }}
                              resizeMode="cover"
                            />
                          </Box>
                          <TouchableOpacity
                            onPress={() => setPics((prev) => prev.filter((p) => p !== pic))}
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

                {/* Basic Details */}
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
                      marginBottom={
                        updateError?.type === "validation" && updateError.fields["Name"] ? "s" : "l"
                      }
                    />
                    {updateError?.type === "validation" && updateError.fields["Name"] && (
                      <Text variant="caption" color="destructive" marginBottom="l">
                        {updateError.fields["Name"]}
                      </Text>
                    )}

                    <Input
                      label="AGE"
                      value={age}
                      onChangeText={setAge}
                      keyboardType="numeric"
                      placeholder="Your age"
                      marginBottom={
                        updateError?.type === "validation" && updateError.fields["Age"] ? "s" : "l"
                      }
                    />
                    {updateError?.type === "validation" && updateError.fields["Age"] && (
                      <Text variant="caption" color="destructive" marginBottom="l">
                        {updateError?.type === "validation" && updateError.fields["Age"]}
                      </Text>
                    )}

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
                      {updateError?.type === "validation" && updateError.fields["Gender"] && (
                        <Text variant="caption" color="destructive" marginTop="s">
                          {updateError?.type === "validation" && updateError.fields["Gender"]}
                        </Text>
                      )}
                    </Box>
                  </Box>
                </Box>

                {/* Location & Region */}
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
                    {updateError?.type === "validation" && updateError.fields["Region"] && (
                      <Text variant="caption" color="destructive" marginBottom="s">
                        {updateError?.type === "validation" && updateError.fields["Region"]}
                      </Text>
                    )}
                    <Text variant="caption" color="mutedForeground" fontStyle="italic">
                      Your feed will be personalized based on this region.
                    </Text>
                  </Box>
                </Box>

                {/* Account Info */}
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
                          <MaterialIcons
                            name="lock"
                            size={16}
                            color={theme.colors.mutedForeground}
                          />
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
                    onPress={handleSubmit}
                    isLoading={busy}
                    disabled={busy}
                    block
                  />
                  <Button
                    label="DISCARD CHANGES"
                    variant="ghost"
                    onPress={() => router.back()}
                    disabled={busy}
                    block
                    marginTop="s"
                  />
                </Box>
              </Box>
            </ScrollView>
          </KeyboardAvoidingView>
        </DesktopContainer>
      </Box>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  editBadge: { position: "absolute", bottom: 0, right: 0, zIndex: 10 },
  removeImageBadge: { position: "absolute", top: -8, right: -8, zIndex: 20 },
});
