import React, { useState } from "react";
import { useDisclosure } from "@/hooks/use-disclosure";
import { Platform, ScrollView, Pressable, Image, ActivityIndicator, Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { router, useLocalSearchParams, Link } from "expo-router";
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
import { UploadResponse, Region } from "@/types/api";
import { Dialog } from "@/components/ui/dialog";
import { useMutation, useQuery } from "@tanstack/react-query";
import { TokenPair, User } from "@/types/auth";
import { AxiosError, isAxiosError } from "axios";
import { queryClient } from "@/libs/query";
import { SITE_URL } from "@/utils/cfg";
import { toast } from "@/libs/toast";
import http from "@/libs/http";
import { GoogleButton } from "@/components/auth/GoogleButton";

const accountSchema = z.object({
  name: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(30, "Name must be at most 30 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const profileSchema = z.object({
  age: z
    .number({ message: "Age is required" })
    .min(13, "You must be at least 13 years old")
    .max(120, "Please enter a valid age"),
  gender: z.enum(["male", "female", "other"], { message: "Gender is required" }),
  currency: z.string().min(1, "Currency is required"),
});

type Step = "account" | "profile" | "photos";
type FormField = "name" | "email" | "password" | "age" | "gender" | "currency";
type FieldErrors = Partial<Record<FormField, string>>;

type RegisterResponse = { tokens: TokenPair; user: User };
type RegisterError = { type: "server"; message: string } | { type: "network" };

interface FormData {
  name: string;
  email: string;
  password: string;
  age: string;
  gender: "male" | "female" | "other" | "";
  currency: string;
  pics: string[];
}

export default function Register() {
  const theme = useTheme<Theme>();
  const { authenticate } = useAuth();
  const { googleToken } = useLocalSearchParams<{ googleToken?: string }>();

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
  const [step, setStep] = useState<Step>(googleToken ? "profile" : "account");
  console.log("RENDERED STEP:", step);
  const [secureTextEntry, setSecureTextEntry] = useState(true);
  const skipDialog = useDisclosure();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [form, setForm] = useState<FormData>({
    name: "",
    email: "",
    password: "",
    age: "",
    gender: "",
    currency: "",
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

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      update("pics", [result.assets[0].uri]);
    }
  };

  const handleNext = () => {
    if (step === "account") {
      console.log("handleNext account", form);
      const result = accountSchema.safeParse({
        name: form.name,
        email: form.email,
        password: form.password,
      });
      console.log("validation result:", result.success, form);
      if (!result.success) {
        console.error("VALIDATION FAILED:", result.error.format());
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
        currency: form.currency,
      });
      if (!result.success) {
        const flat = z.flattenError(result.error).fieldErrors;
        setFieldErrors({
          age: flat.age?.[0],
          gender: flat.gender?.[0],
          currency: flat.currency?.[0],
        });
        return;
      }
      setStep("photos");
    }
  };

  const handleBack = () => {
    if (step === "profile") {
      if (googleToken) router.replace("/login");
      else setStep("account");
    } else if (step === "photos") setStep("profile");
  };

  const googleMutate = useMutation<RegisterResponse, RegisterError, string>({
    mutationFn: async (token: string) => {
      try {
        const { data: tokens } = await http.post<TokenPair>(
          "/auth/oauth/google/callback",
          { token },
          {
            skipAuth: true,
          },
        );
        const { data: user } = await http.get<User>("/auth/me", {
          headers: { Authorization: `Bearer ${tokens.access}` },
          skipAuth: true,
        });
        return { tokens, user };
      } catch (err: unknown) {
        if (isAxiosError(err)) {
          if (!err.response) throw { type: "network" } satisfies RegisterError;
          if (err.response.status === 422 && err.response.data?.error === "registration_required") {
            router.setParams({ googleToken: token });
            setStep("profile");
            throw { type: "server", message: "" };
          }
        }
        const axiosErr = err as AxiosError<{ error: string }>;
        const msg = axiosErr.response?.data?.error || "Google Sign-In failed";
        throw { type: "server", message: msg } satisfies RegisterError;
      }
    },
    onSuccess: ({ tokens, user }) => {
      authenticate(tokens);
      queryClient.setQueryData(["/auth/me"], user);
      router.replace("/(tabs)/home");
    },
    onError: (err) => {
      if (err.type === "network") toast.error("No internet connection.");
      else if (err.type === "server" && err.message) toast.error(err.message);
    },
  });

  const {
    mutate,
    isPending,
    error: registerError,
  } = useMutation<RegisterResponse, RegisterError>({
    mutationFn: async () => {
      const ageNum = parseInt(form.age);
      try {
        const payload: Record<string, unknown> = {};
        if (googleToken) {
          payload.token = googleToken;
        } else {
          payload.name = form.name;
          payload.email = form.email;
          payload.password = form.password;
        }

        if (!isNaN(ageNum)) payload.age = ageNum;
        if (form.gender) payload.gender = form.gender;
        if (form.currency) payload.currency = form.currency;

        const endpoint = googleToken ? "/auth/oauth/google/callback" : "/auth/register";
        const { data: tokens } = await http.post<TokenPair>(endpoint, payload, {
          skipAuth: true,
        });

        const options = {
          headers: { Authorization: `Bearer ${tokens.access}` },
          skipAuth: true,
        };

        const uploadedPics: string[] = [];
        try {
          for (const uri of form.pics) {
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
            const { data: uploadRes } = await http.post<UploadResponse>(
              "/auth/upload",
              fd,
              options,
            );
            uploadedPics.push(uploadRes.path);
          }
        } catch (uploadError) {
          console.error("Photo upload failed:", uploadError);
          toast.error(
            "Registration successful, but some photos failed to upload. You can add them later.",
          );
        }

        const { data: user } =
          uploadedPics.length > 0
            ? await http.put<User>("/auth/me", { pics: uploadedPics }, options)
            : await http.get<User>("/auth/me", options);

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
        toast.error("No internet. Check your connection.");
      } else if (err.type === "server" && err.message === "invalid token") {
        toast.error("Your Google session expired. Please log in again.");
        router.replace("/login");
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
                      Let&apos;s start with the basics.
                    </Text>
                  </Box>

                  <Input
                    label="Name"
                    value={form.name}
                    onChangeText={(text) => update("name", text)}
                    onBlur={() => validate("name", accountSchema.shape.name, form.name)}
                    placeholder="e.g. Jamie"
                    autoCapitalize="words"
                    marginBottom="m"
                    returnKeyType="next"
                    textContentType="name"
                    importantForAutofill="yes"
                    testID="name-input"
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
                    testID="email-input"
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
                      placeholder="••••••••"
                      secureTextEntry={secureTextEntry}
                      marginBottom="l"
                      returnKeyType="done"
                      onSubmitEditing={handleNext}
                      textContentType="newPassword"
                      importantForAutofill="yes"
                      testID="password-input"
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
                      Personalize your recommendations.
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
                    testID="age-input"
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
                          testID={`gender-${g}`}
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
                    value={form.currency}
                    onValueChange={(val) => {
                      update("currency", val);
                      validate("currency", profileSchema.shape.currency, val);
                    }}
                    options={regions.map((r) => ({ label: r.Name, value: r.Code }))}
                    placeholder="Choose your region"
                    marginBottom={regionsError ? "s" : "xxl"}
                    testID="region-select"
                    error={fieldErrors.currency ? [fieldErrors.currency] : undefined}
                  />
                  {regionsError && (
                    <Box
                      flexDirection="row"
                      alignItems="center"
                      gap="s"
                      marginBottom="xxl"
                      backgroundColor="accent"
                      padding="m"
                      borderRadius="m"
                      style={{ borderWidth: 1, borderColor: theme.colors.destructive + "30" }}
                    >
                      <Ionicons
                        name="alert-circle-outline"
                        size={20}
                        color={theme.colors.destructive}
                      />
                      <Text variant="body" fontSize={14} color="foreground" flex={1}>
                        Couldn&apos;t load regions. Tap to retry.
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
                      Add a photo
                    </Text>
                    <Text variant="body" color="mutedForeground">
                      For better recommendations. Kept private.
                    </Text>
                  </Box>

                  <Box alignItems="center" marginBottom="xxl">
                    {form.pics.length > 0 ? (
                      <Box position="relative" width={180} height={240}>
                        <Image
                          source={{ uri: form.pics[0] }}
                          style={{ width: "100%", height: "100%", borderRadius: 12 }}
                        />
                        <Pressable
                          onPress={() => update("pics", [])}
                          style={{
                            position: "absolute",
                            top: -12,
                            right: -12,
                            backgroundColor: theme.colors.destructive,
                            borderRadius: 16,
                            width: 32,
                            height: 32,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Ionicons name="close" size={20} color={theme.colors.background} />
                        </Pressable>
                      </Box>
                    ) : (
                      <Pressable onPress={pickImage} style={{ width: 180, height: 240 }}>
                        <Box
                          width="100%"
                          height="100%"
                          borderWidth={2}
                          borderColor="muted"
                          borderRadius="l"
                          borderStyle="dashed"
                          backgroundColor="muted"
                          alignItems="center"
                          justifyContent="center"
                        >
                          <Ionicons
                            name="camera-outline"
                            size={48}
                            color={theme.colors.mutedForeground}
                          />
                          <Text variant="bodyMedium" color="mutedForeground" marginTop="m">
                            Tap to add
                          </Text>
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
                    label={
                      step === "photos"
                        ? form.pics.length > 0
                          ? "Create account"
                          : "Skip for now"
                        : "Next"
                    }
                    onPress={step === "photos" ? () => handleSubmit() : handleNext}
                    isLoading={isPending}
                    variant="primary"
                    block
                    testID="next-button"
                  />
                </Box>
              </Box>

              {step === "account" && (
                <>
                  <Box flexDirection="row" alignItems="center" marginVertical="xl">
                    <Box flex={1} height={1} backgroundColor="muted" />
                    <Text variant="caption" color="mutedForeground" marginHorizontal="m">
                      Or continue with
                    </Text>
                    <Box flex={1} height={1} backgroundColor="muted" />
                  </Box>

                  <GoogleButton
                    onSuccess={(token) => googleMutate.mutate(token)}
                    isLoading={googleMutate.isPending}
                  />

                  <Box marginTop="xl" paddingHorizontal="m">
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
                    <Link href="/login" asChild>
                      <Button
                        label="Log In"
                        variant="link"
                        paddingHorizontal="none"
                        paddingVertical="none"
                      />
                    </Link>
                  </Box>
                </>
              )}
            </Box>
          </ScrollView>
        </KeyboardAvoidingView>

        <Dialog visible={skipDialog.isOpen} onClose={skipDialog.close} title="Skip your photo?">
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
              A photo improves your recommendations. You can always add one later.
            </Text>
          </Box>
          <Box gap="m">
            <Button label="Add photo" variant="primary" onPress={skipDialog.close} block />
            <Button label="Skip" variant="outline" onPress={() => handleSubmit(true)} block />
          </Box>
        </Dialog>
      </Box>
    </SafeAreaView>
  );
}
