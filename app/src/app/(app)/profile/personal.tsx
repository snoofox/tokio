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
import { DesktopContainer } from "@/components/ui/container";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AnyError, UploadResponse, UploadError, Region } from "@/types/api";
import { Shimmer } from "@/components/ui/shimmer";
import { AxiosError, isAxiosError } from "axios";
import { ScreenHeader } from "@/components/ui/header";
import { Avatar } from "@/components/ui/avatar";
import { toast } from "@/libs/toast";
import { toMsg } from "@/libs/error";
import Await from "@/components/ui/await";
import http from "@/libs/http";
import { thumbURL, uploadFileName } from "@/utils/image";

const profileSchema = z.object({
  Name: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(30, "Name must be at most 30 characters"),
  Age: z
    .number({ message: "Age is required" })
    .min(13, "You must be at least 13 years old")
    .max(120, "Please enter a valid age"),
  Gender: z.enum(["male", "female", "other"], { message: "Gender is required" }),
  Currency: z.string().min(1, "Currency is required"),
});

type UpdateError =
  | { type: "validation"; fields: Record<string, string> }
  | { type: "server"; message: string }
  | { type: "network" };

export default function PersonalScreen() {
  const theme = useTheme<Theme>();
  const query = useQuery<User, AnyError>({
    queryKey: ["/auth/me"],
  });

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "bottom"]}
    >
      <Box flex={1} backgroundColor="background">
        <DesktopContainer maxWidth={600}>
          <Await state={query} fallback={<Skeleton />} showBack>
            {(user) => <PersonalForm user={user} />}
          </Await>
        </DesktopContainer>
      </Box>
    </SafeAreaView>
  );
}

function PersonalForm({ user }: { user: User }) {
  const theme = useTheme<Theme>();
  const qc = useQueryClient();
  const {
    data: regions = [],
    isError: regionsError,
    refetch: refetchRegions,
    isRefetching: isRefetchingRegions,
  } = useQuery<Region[]>({
    queryKey: ["/regions"],
    staleTime: 3600000,
  });

  const [name, setName] = useState(user.Name ?? "");
  const [age, setAge] = useState(user.Age?.toString() ?? "");
  const [gender, setGender] = useState(user.Gender ?? "");
  const [currency, setCurrency] = useState(user.Currency ?? "");
  const [avatar, setAvatar] = useState(user.Avatar ?? "");
  const [pics, setPics] = useState<string[]>(() => {
    if (!user.Pics) return [];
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
      const parsed = profileSchema.safeParse({
        Name: payload.Name,
        Age: payload.Age,
        Gender: payload.Gender,
        Currency: payload.Currency,
      });
      if (!parsed.success) {
        const fields: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path[0];
          if (typeof key === "string") fields[key] = issue.message;
        }
        throw { type: "validation", fields } satisfies UpdateError;
      }

      try {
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
      qc.setQueryData(["/auth/me"], updated);
      toast.success("Profile updated", {
        action: { label: "OK", onClick: () => router.back() },
      });
    },
    onError: (err) => {
      if (err.type === "network") toast.error("No internet connection. Please try again.");
      else if (err.type === "server" && err.message) toast.error(err.message);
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
          const name = uploadFileName(blob, "photo");
          if (!name) throw new Error("Unsupported image format.");
          fd.append("image", blob, name);
        } else {
          const name = uri.split("/").pop() ?? "photo.jpg";
          fd.append("image", {
            uri,
            name: /\.(jpe?g|png|webp)$/i.test(name) ? name : name + ".jpg",
            type: "image/jpeg",
          } as unknown as Blob);
        }
        const { data } = await http.post<UploadResponse>("/auth/upload", fd);
        return data;
      } catch (err) {
        if (isAxiosError(err) && !err.response) throw { type: "network" } satisfies UploadError;
        throw {
          type: "server",
          message: toMsg(err, "Upload failed"),
        } satisfies UploadError;
      }
    },
    onError: (err) => {
      toast.error(
        err.type === "network" ? "No internet connection. Please try again." : err.message,
      );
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
      quality: 0.9,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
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
      quality: 0.9,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      uploadImage(result.assets[0].uri, {
        onSuccess: ({ path }) => setPics([path]),
      });
    }
  };

  const busy = isUpdating || isUploading;

  return (
    <>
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
            <TouchableOpacity activeOpacity={0.8} onPress={pickAvatar}>
              <Box position="relative">
                {avatar ? (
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
                      source={{ uri: thumbURL(avatar) }}
                      style={{ width: "100%", height: "100%" }}
                      resizeMode="cover"
                    />
                  </Box>
                ) : (
                  <Avatar name={user?.Name || "Anon"} size={100} />
                )}
                <Box style={styles.editBadge}>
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
                    <MaterialIcons
                      name="camera-alt"
                      size={20}
                      color={theme.colors.secondaryForeground}
                    />
                  </Box>
                </Box>
              </Box>
            </TouchableOpacity>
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
                <Text variant="captionExtraBold" color="foreground" style={{ letterSpacing: 1 }}>
                  Your photo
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
                <Box alignItems="center" marginTop="s">
                  {pics.length > 0 ? (
                    <Box position="relative" width={160} height={200}>
                      <Image
                        source={{ uri: thumbURL(pics[0]) }}
                        style={{ width: "100%", height: "100%", borderRadius: 12 }}
                        resizeMode="cover"
                      />
                      <TouchableOpacity
                        onPress={() => setPics([])}
                        style={{
                          position: "absolute",
                          top: -10,
                          right: -10,
                          backgroundColor: theme.colors.destructive,
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <MaterialIcons
                          name="close"
                          size={18}
                          color={theme.colors.destructiveForeground}
                        />
                      </TouchableOpacity>
                    </Box>
                  ) : (
                    <TouchableOpacity onPress={pickImage} style={{ width: 160, height: 200 }}>
                      <Box
                        width="100%"
                        height="100%"
                        borderRadius="l"
                        borderWidth={2}
                        borderColor="muted"
                        borderStyle="dashed"
                        backgroundColor="muted"
                        alignItems="center"
                        justifyContent="center"
                      >
                        <MaterialIcons
                          name="add-a-photo"
                          size={36}
                          color={theme.colors.mutedForeground}
                        />
                        <Text variant="bodyMedium" color="mutedForeground" marginTop="m">
                          Tap to add
                        </Text>
                      </Box>
                    </TouchableOpacity>
                  )}
                </Box>
                <Text
                  variant="caption"
                  color="mutedForeground"
                  marginTop="l"
                  style={{ fontSize: 12, textAlign: "center" }}
                >
                  This helps us understand your unique style, and it&apos;s kept 100% private.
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
                <Text variant="captionExtraBold" color="foreground" style={{ letterSpacing: 1 }}>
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

                <Box marginBottom="m">
                  <Text
                    variant="bodyExtraBold"
                    marginBottom="m"
                    style={{ fontSize: 14, color: theme.colors.mutedForeground }}
                  >
                    GENDER
                  </Text>
                  <Box flexDirection="row" gap="m">
                    {(["male", "female", "other"] as const).map((g) => {
                      const selected = gender === g;
                      return (
                        <TouchableOpacity key={g} onPress={() => setGender(g)} style={{ flex: 1 }}>
                          <Box
                            paddingVertical="m"
                            paddingHorizontal="s"
                            borderRadius="m"
                            alignItems="center"
                            justifyContent="center"
                            backgroundColor={selected ? "primary" : "card"}
                            borderWidth={1}
                            borderColor={selected ? "primary" : "muted"}
                          >
                            <MaterialIcons
                              name={g === "other" ? "person-outline" : g}
                              size={24}
                              color={
                                selected ? theme.colors.primaryForeground : theme.colors.foreground
                              }
                            />
                          </Box>
                        </TouchableOpacity>
                      );
                    })}
                  </Box>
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
                <Text variant="captionExtraBold" color="foreground" style={{ letterSpacing: 1 }}>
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
                  value={currency}
                  onValueChange={setCurrency}
                  options={regions.map((r) => ({ label: r.Code, value: r.Code }))}
                  placeholder="Select your region"
                  marginBottom="s"
                />
                {regionsError && (
                  <Box
                    flexDirection="row"
                    alignItems="center"
                    gap="s"
                    marginBottom="s"
                    padding="m"
                    backgroundColor="accent"
                    borderRadius="m"
                    style={{ borderWidth: 1, borderColor: theme.colors.destructive + "30" }}
                  >
                    <MaterialIcons
                      name="error-outline"
                      size={20}
                      color={theme.colors.destructive}
                    />
                    <Text variant="body" fontSize={14} flex={1}>
                      Failed to load regions.
                    </Text>
                    <Button
                      label="Retry"
                      variant="outline"
                      onPress={() => refetchRegions()}
                      isLoading={isRefetchingRegions}
                      style={{ paddingVertical: 4, paddingHorizontal: 12, borderRadius: 4 }}
                    />
                  </Box>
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
                  style={{ letterSpacing: 1 }}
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
                    Your email is tied to the account you signed up with and can&apos;t be changed.
                  </Text>
                </Box>
              </Box>
            </Box>

            {updateError?.type === "validation" &&
              Object.keys(updateError.fields).map((key) => (
                <Text key={key} variant="caption" color="destructive" marginBottom="l">
                  {updateError.fields[key]}
                </Text>
              ))}

            <Box marginTop="m" gap="m">
              <Button
                label="UPDATE PROFILE"
                onPress={() =>
                  updateProfile({
                    Name: name,
                    Age: parseInt(age, 10),
                    Gender: gender,
                    Currency: currency,
                    Avatar: avatar,
                    Pics: pics,
                  })
                }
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
    </>
  );
}

function Skeleton() {
  const theme = useTheme<Theme>();
  return (
    <Box flex={1} testID="personal-info-skeleton">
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

const styles = StyleSheet.create({
  editBadge: { position: "absolute", bottom: 0, right: 0, zIndex: 10 },
  removeImageBadge: { position: "absolute", top: -8, right: -8, zIndex: 20 },
});
