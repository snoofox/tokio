import React, { useState } from "react";
import { useDisclosure } from "@/hooks/use-disclosure";
import { Platform, ScrollView, Pressable, Image, ActivityIndicator, Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { z } from "zod";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { useAuth } from "@/ctx/auth";
import { UploadResponse, UploadError, Region } from "@/types/api";
import { Dialog } from "@/components/ui/dialog";
import { useMutation, useQuery } from "@tanstack/react-query";
import { TokenPair, User } from "@/types/auth";
import { AxiosError, isAxiosError } from "axios";
import { queryClient } from "@/libs/query";
import { SITE_URL } from "@/utils/cfg";
import { toast } from "@/libs/toast";
import http from "@/libs/http";

const accountSchema = z.object({
  name: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(30, "Name must be at most 30 characters"),
  email: z.email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const profileSchema = z.object({
  age: z
    .number({ message: "Age is required" })
    .min(13, "You must be at least 13 years old")
    .max(120, "Please enter a valid age"),
  gender: z.enum(["male", "female", "other"], { message: "Gender is required" }),
  region: z.string().min(1, "Region is required"),
});

type Step = "account" | "profile" | "photos";
type FormField = "name" | "email" | "password" | "age" | "gender" | "region";
type FieldErrors = Partial<Record<FormField, string>>;

type RegisterResponse = { tokens: TokenPair; user: User };
type RegisterError = { type: "server"; message: string } | { type: "network" };

interface FormData {
  name: string;
  email: string;
  password: string;
  age: string;
  gender: "male" | "female" | "other" | "";
  region: string;
  pics: string[];
}

export default function Register() {
  const theme = useTheme<Theme>();
  const { authenticate } = useAuth();
  const {
    data: regions = [],
    isLoading: regionsLoading,
    isError: regionsError,
    refetch: refetchRegions,
    isRefetching: isRefetchingRegions,
  } = useQuery<Region[]>({
    queryKey: ["/regions"],
    staleTime: 3600000,
  });
  const [step, setStep] = useState<Step>("account");
  const [secureTextEntry, setSecureTextEntry] = useState(true);
  const skipDialog = useDisclosure();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [form, setForm] = useState<FormData>({
    name: "",
    email: "",
    password: "",
    age: "",
    gender: "",
    region: "",
    pics: [],
  });

  const update = (key: keyof FormData, value: string | string[]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const validate = (field: FormField, schema: z.ZodTypeAny, value: unknown) => {
    const result = schema.safeParse(value);
    setFieldErrors((prev) => ({
      ...prev,
      [field]: result.success ? undefined : result.error.issues[0].message,
    }));
  };

  const { mutate: uploadImage, isPending: uploadingImage } = useMutation<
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
      } catch (err: unknown) {
        if (isAxiosError(err) && !err.response) throw { type: "network" } satisfies UploadError;

        const axiosErr = err as AxiosError<{ error?: string }>;
        const msg = axiosErr.response?.data?.error || "Something went wrong";
        throw { type: "server", message: msg } satisfies UploadError;
      }
    },
    onSuccess: ({ path }) => {
      update("pics", [...form.pics, path]);
    },
    onError: (err) => {
      toast.error(err.type === "network" ? "Network error" : err.message);
    },
  });

  const pickImage = async () => {
    if (form.pics.length >= 5) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      uploadImage(result.assets[0].uri);
    }
  };

  const handleNext = () => {
    if (step === "account") {
      const result = accountSchema.safeParse({
        name: form.name,
        email: form.email,
        password: form.password,
      });
      if (!result.success) {
        const flat = z.flattenError(result.error).fieldErrors;
        setFieldErrors({
          name: flat.name?.[0],
          email: flat.email?.[0],
          password: flat.password?.[0],
        });
        return;
      }
      setStep("profile");
    } else if (step === "profile") {
      const ageNum = parseInt(form.age);
      const result = profileSchema.safeParse({
        age: isNaN(ageNum) ? undefined : ageNum,
        gender: form.gender,
        region: form.region,
      });
      if (!result.success) {
        const flat = z.flattenError(result.error).fieldErrors;
        setFieldErrors({ age: flat.age?.[0], gender: flat.gender?.[0], region: flat.region?.[0] });
        return;
      }
      setStep("photos");
    }
  };

  const handleBack = () => {
    if (step === "profile") setStep("account");
    else if (step === "photos") setStep("profile");
  };

  const {
    mutate,
    isPending,
    error: registerError,
  } = useMutation<RegisterResponse, RegisterError>({
    mutationFn: async () => {
      const ageNum = parseInt(form.age);
      try {
        const payload: Record<string, unknown> = {
          name: form.name,
          email: form.email,
          password: form.password,
        };

        if (ageNum) payload.age = ageNum;
        if (form.gender) payload.gender = form.gender;
        if (form.region) payload.region = form.region;
        if (form.pics) payload.pics = form.pics;

        const { data: tokens } = await http.post<TokenPair>("/auth/register", payload, {
          skipAuth: true,
        });
        const { data: user } = await http.get<User>("/auth/me", {
          headers: { Authorization: `Bearer ${tokens.access}` },
          skipAuth: true,
        });
        return { tokens, user };
      } catch (err: unknown) {
        if (isAxiosError(err) && !err.response) {
          throw { type: "network" } satisfies RegisterError;
        }
        const axiosErr = err as AxiosError<{ error?: string; errors?: Record<string, string> }>;
        const errors = axiosErr.response?.data?.errors;
        const msg = errors
          ? Object.values(errors)[0]
          : (axiosErr.response?.data?.error ?? "Registration failed");
        throw { type: "server", message: msg } satisfies RegisterError;
      }
    },
    onSuccess: ({ tokens, user }) => {
      authenticate(tokens);
      queryClient.setQueryData(["/auth/me"], user);
      router.replace("/(tabs)/home");
    },
    onError: (err) => {
      if (err.type === "network") {
        toast.error("No internet connection. Please try again.");
      }
    },
  });

  const handleSubmit = (forceSkip = false) => {
    if (form.pics.length === 0 && !forceSkip) {
      skipDialog.open();
      return;
    }
    skipDialog.close();
    mutate();
  };

  const steps: Step[] = ["account", "profile", "photos"];

  if (regionsLoading && regions.length === 0) {
    return (
      <Box flex={1} backgroundColor="background" alignItems="center" justifyContent="center">
        <ActivityIndicator color={theme.colors.primary} />
      </Box>
    );
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "bottom", "left", "right"]}
    >
      <Box flex={1} backgroundColor="background">
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
            <Box
              width="100%"
              maxWidth={450}
              alignSelf="center"
              paddingHorizontal="l"
              paddingVertical="xl"
            >
              <Box flexDirection="row" gap="s" marginBottom="xl">
                {steps.map((s, i) => (
                  <Box
                    key={s}
                    flex={1}
                    height={4}
                    borderRadius="full"
                    backgroundColor={i <= steps.indexOf(step) ? "primary" : "muted"}
                  />
                ))}
              </Box>

              {step === "account" && (
                <>
                  <Box marginBottom="xl">
                    <Text variant="header" marginBottom="s">
                      Create an account
                    </Text>
                    <Text variant="body" color="mutedForeground">
                      Let&apos;s start with your basic information
                    </Text>
                  </Box>

                  <Input
                    label="Full Name"
                    value={form.name}
                    onChangeText={(text) => update("name", text)}
                    onBlur={() => validate("name", accountSchema.shape.name, form.name)}
                    placeholder="John Doe"
                    autoCapitalize="words"
                    marginBottom="m"
                    returnKeyType="next"
                    textContentType="name"
                    importantForAutofill="yes"
                    error={fieldErrors.name ? [fieldErrors.name] : undefined}
                  />

                  <Input
                    label="Email"
                    value={form.email}
                    onChangeText={(text) => update("email", text)}
                    onBlur={() => validate("email", accountSchema.shape.email, form.email)}
                    placeholder="hello@example.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    marginBottom="m"
                    returnKeyType="next"
                    textContentType="emailAddress"
                    importantForAutofill="yes"
                    error={fieldErrors.email ? [fieldErrors.email] : undefined}
                  />

                  <Box position="relative">
                    <Input
                      label="Password"
                      value={form.password}
                      onChangeText={(text) => update("password", text)}
                      onBlur={() =>
                        validate("password", accountSchema.shape.password, form.password)
                      }
                      placeholder="Your password"
                      secureTextEntry={secureTextEntry}
                      marginBottom="l"
                      returnKeyType="done"
                      onSubmitEditing={handleNext}
                      textContentType="newPassword"
                      importantForAutofill="yes"
                      error={fieldErrors.password ? [fieldErrors.password] : undefined}
                    />
                    <Pressable
                      onPress={() => setSecureTextEntry(!secureTextEntry)}
                      style={{ position: "absolute", right: 0, top: 0, padding: 8, zIndex: 1 }}
                    >
                      <Text variant="captionSemiBold">{secureTextEntry ? "Show" : "Hide"}</Text>
                    </Pressable>
                  </Box>
                </>
              )}

              {step === "profile" && (
                <>
                  <Box marginBottom="xl">
                    <Text variant="header" marginBottom="s">
                      Tell us about yourself
                    </Text>
                    <Text variant="body" color="mutedForeground">
                      This helps us personalize your experience
                    </Text>
                  </Box>

                  <Input
                    label="Age"
                    value={form.age}
                    onChangeText={(text) => update("age", text.replace(/[^0-9]/g, ""))}
                    onBlur={() => {
                      const n = parseInt(form.age);
                      validate("age", profileSchema.shape.age, isNaN(n) ? undefined : n);
                    }}
                    placeholder="25"
                    keyboardType="number-pad"
                    marginBottom="m"
                    returnKeyType="done"
                    error={fieldErrors.age ? [fieldErrors.age] : undefined}
                  />

                  <Box marginBottom="l">
                    <Text variant="bodySemiBold" marginBottom="s" fontSize={13} color="foreground">
                      Gender
                    </Text>
                    <Box flexDirection="row" gap="s" marginBottom={fieldErrors.gender ? "s" : "l"}>
                      {(["male", "female", "other"] as const).map((g) => (
                        <Pressable
                          key={g}
                          onPress={() => {
                            update("gender", g);
                            validate("gender", profileSchema.shape.gender, g);
                          }}
                          style={{ flex: 1 }}
                        >
                          <Box
                            paddingVertical="m"
                            alignItems="center"
                            borderRadius="m"
                            backgroundColor={form.gender === g ? "primary" : "card"}
                            borderWidth={1}
                            borderColor={
                              form.gender === g
                                ? "primary"
                                : fieldErrors.gender
                                  ? "destructive"
                                  : "muted"
                            }
                          >
                            <Text
                              variant={form.gender === g ? "bodyBold" : "bodyMedium"}
                              color={form.gender === g ? "background" : "mutedForeground"}
                              style={{ textTransform: "capitalize" }}
                            >
                              {g}
                            </Text>
                          </Box>
                        </Pressable>
                      ))}
                    </Box>
                    {fieldErrors.gender && (
                      <Text variant="caption" color="destructive">
                        {fieldErrors.gender}
                      </Text>
                    )}
                  </Box>

                  <Select
                    label="Region"
                    value={form.region}
                    onValueChange={(val) => {
                      update("region", val);
                      validate("region", profileSchema.shape.region, val);
                    }}
                    options={regions.map((r) => ({ label: r.Name, value: r.Code }))}
                    placeholder="Choose your region"
                    marginBottom="xxl"
                    error={fieldErrors.region ? [fieldErrors.region] : undefined}
                  />
                  {regionsError && (
                    <Box flexDirection="row" alignItems="center" gap="s" marginTop="xs">
                      <Text variant="caption" color="destructive">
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
                </>
              )}

              {step === "photos" && (
                <>
                  <Box marginBottom="xl">
                    <Text variant="header" marginBottom="s">
                      Add your photos
                    </Text>
                    <Text variant="body" color="mutedForeground">
                      These photos help Tokio understand your style and body type for better
                      recommendations.
                    </Text>
                  </Box>

                  <Box flexDirection="row" flexWrap="wrap" gap="m" marginBottom="xxl">
                    {form.pics.map((pic, i) => (
                      <Box key={i} width={100} height={130} position="relative">
                        <Image
                          source={{ uri: pic }}
                          style={{ width: "100%", height: "100%", borderRadius: 4 }}
                        />
                        <Pressable
                          onPress={() =>
                            update(
                              "pics",
                              form.pics.filter((_, j) => j !== i),
                            )
                          }
                          style={{
                            position: "absolute",
                            top: -8,
                            right: -8,
                            backgroundColor: theme.colors.destructive,
                            borderRadius: 12,
                            width: 24,
                            height: 24,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Ionicons name="close" size={16} color={theme.colors.background} />
                        </Pressable>
                      </Box>
                    ))}

                    {form.pics.length < 5 && (
                      <Pressable onPress={pickImage} disabled={uploadingImage}>
                        <Box
                          width={100}
                          height={130}
                          borderWidth={1}
                          borderColor="muted"
                          borderRadius="m"
                          borderStyle="dashed"
                          backgroundColor="muted"
                          alignItems="center"
                          justifyContent="center"
                        >
                          {uploadingImage ? (
                            <ActivityIndicator color={theme.colors.primary} />
                          ) : (
                            <Ionicons name="add" size={28} color={theme.colors.mutedForeground} />
                          )}
                        </Box>
                      </Pressable>
                    )}
                  </Box>
                </>
              )}

              {registerError?.type === "server" && (
                <Box marginBottom="m">
                  <Text variant="caption" color="destructive" textAlign="center">
                    {registerError.message}
                  </Text>
                </Box>
              )}

              <Box flexDirection="row" gap="m">
                {step !== "account" && (
                  <Box flex={1}>
                    <Button label="Back" onPress={handleBack} variant="outline" block />
                  </Box>
                )}
                <Box flex={1}>
                  <Button
                    label={step === "photos" ? (form.pics.length > 0 ? "Done!" : "Skip") : "Next"}
                    onPress={step === "photos" ? () => handleSubmit() : handleNext}
                    isLoading={isPending}
                    variant="primary"
                    block
                  />
                </Box>
              </Box>

              {step === "account" && (
                <>
                  <Box marginTop="l" paddingHorizontal="m">
                    <Text
                      variant="caption"
                      color="mutedForeground"
                      textAlign="center"
                      lineHeight={18}
                    >
                      By signing up, you agree to our{" "}
                      <Text
                        variant="captionBold"
                        color="primary"
                        onPress={() => Linking.openURL(`${SITE_URL}/tos`)}
                      >
                        Terms
                      </Text>
                      {" and "}
                      <Text
                        variant="captionBold"
                        color="primary"
                        onPress={() => Linking.openURL(`${SITE_URL}/privacy-policy`)}
                      >
                        Privacy Policy
                      </Text>
                    </Text>
                  </Box>

                  <Box
                    marginTop="xl"
                    flexDirection="row"
                    justifyContent="center"
                    alignItems="center"
                  >
                    <Text variant="body" color="mutedForeground">
                      Already have an account?{" "}
                    </Text>
                    <Button
                      label="Sign In"
                      variant="link"
                      onPress={() => router.push("/login")}
                      paddingHorizontal="none"
                      paddingVertical="none"
                    />
                  </Box>
                </>
              )}
            </Box>
          </ScrollView>
        </KeyboardAvoidingView>

        <Dialog visible={skipDialog.isOpen} onClose={skipDialog.close} title="Missing Photos?">
          <Box alignItems="center" marginBottom="l">
            <Box
              width={60}
              height={60}
              borderRadius="full"
              backgroundColor="accent"
              alignItems="center"
              justifyContent="center"
              marginBottom="m"
            >
              <Ionicons name="camera-outline" size={32} color={theme.colors.primary} />
            </Box>
            <Text variant="body" color="mutedForeground" textAlign="center" lineHeight={22}>
              To get the best AI style and fit suggestions, we recommend uploading at least one
              clear picture of your face.
            </Text>
          </Box>
          <Box gap="m">
            <Button label="Add Photos" variant="primary" onPress={skipDialog.close} block />
            <Button
              label="Skip anyway"
              variant="outline"
              onPress={() => handleSubmit(true)}
              block
            />
          </Box>
        </Dialog>
      </Box>
    </SafeAreaView>
  );
}
