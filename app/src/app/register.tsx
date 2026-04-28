import React, { useState } from "react";
import { Platform, ScrollView, Pressable, Image, ActivityIndicator, Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { z } from "zod";
import { useAuth } from "@/ctx/auth";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { useRegions } from "@/hooks/use-regions";
import { SITE_URL } from "@/utils/cfg";
import { getAuthHeaders } from "@/utils/http";
import { BASE_URL } from "@/utils/cfg";
import { Dialog } from "@/components/ui/dialog";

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
    .min(13, "You must be at least 13 years old to create an account")
    .max(120, "Please enter a valid age"),
  gender: z.enum(["male", "female", "other"], { message: "Gender is required" }),
  region: z.string().min(1, "Region is required"),
});

type Step = "account" | "profile" | "photos";

interface OnboardingData {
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
  const { register } = useAuth();
  const { regions, isLoading: regionsLoading } = useRegions();
  const [step, setStep] = useState<Step>("account");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [secureTextEntry, setSecureTextEntry] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showSkipDialog, setShowSkipDialog] = useState(false);

  const [data, setData] = useState<OnboardingData>({
    name: "",
    email: "",
    password: "",
    age: "",
    gender: "",
    region: "",
    pics: [],
  });

  const updateData = (key: keyof OnboardingData, value: string | string[]) => {
    setError(null);
    setData((prev) => ({ ...prev, [key]: value }));
  };

  const pickImage = async () => {
    if (data.pics.length >= 5) {
      setError("Maximum 5 photos allowed");
      return;
    }

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      setError("Permission needed: Please allow access to your photo library.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      await uploadImage(result.assets[0].uri);
    }
  };

  const uploadImage = async (uri: string) => {
    setUploadingImage(true);
    setError(null);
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
      updateData("pics", [...data.pics, path]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload image");
    } finally {
      setUploadingImage(false);
    }
  };

  const removeImage = (index: number) => {
    updateData(
      "pics",
      data.pics.filter((_, i) => i !== index),
    );
  };

  const handleNext = () => {
    setError(null);

    if (step === "account") {
      const result = accountSchema.safeParse({
        name: data.name,
        email: data.email,
        password: data.password,
      });
      if (!result.success) {
        setError(result.error.issues[0].message);
        return;
      }
      setStep("profile");
    } else if (step === "profile") {
      const ageNum = parseInt(data.age);
      const result = profileSchema.safeParse({
        age: isNaN(ageNum) ? undefined : ageNum,
        gender: data.gender,
        region: data.region,
      });
      if (!result.success) {
        setError(result.error.issues[0].message);
        return;
      }
      setStep("photos");
    }
  };

  const handleBack = () => {
    setError(null);
    if (step === "profile") setStep("account");
    else if (step === "photos") setStep("profile");
  };

  const handleSubmit = async (forceSkip = false) => {
    if (data.pics.length === 0 && !forceSkip) {
      setShowSkipDialog(true);
      return;
    }

    setShowSkipDialog(false);
    setError(null);
    setLoading(true);

    try {
      const ageNum = parseInt(data.age);
      if (isNaN(ageNum) || ageNum < 13) {
        setError("You must be at least 13 years old to create an account");
        setLoading(false);
        return;
      }
      const genderValue = data.gender === "" ? undefined : data.gender;

      const resp = await register({
        name: data.name,
        email: data.email,
        password: data.password,
        age: isNaN(ageNum) ? undefined : ageNum,
        gender: genderValue,
        region: data.region,
        pics: data.pics,
      });

      if (!resp.ok) {
        setError(resp.error || "Registration failed");
        setLoading(false);
        return;
      }

      router.replace("/(tabs)/home");
    } catch (error) {
      const err = error as {
        response?: { data?: { error?: string; errors?: Record<string, string> } };
        message?: string;
      };

      if (err.response?.data?.errors) {
        const errors = err.response.data.errors;
        const firstError = Object.values(errors)[0];
        setError(firstError || "Registration failed");
      } else {
        setError(err.response?.data?.error || err.message || "Registration failed");
      }
    } finally {
      setLoading(false);
    }
  };

  const renderStepIndicator = () => {
    const steps: Step[] = ["account", "profile", "photos"];
    const currentIndex = steps.indexOf(step);

    return (
      <Box flexDirection="row" gap="s" marginBottom="xl">
        {steps.map((s, i) => (
          <Box
            key={s}
            flex={1}
            height={4}
            borderRadius="full"
            backgroundColor={i <= currentIndex ? "primary" : "muted"}
          />
        ))}
      </Box>
    );
  };

  const renderAccountStep = () => (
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
        value={data.name}
        onChangeText={(text) => updateData("name", text)}
        placeholder="John Doe"
        autoCapitalize="words"
        marginBottom="m"
        returnKeyType="next"
        textContentType="name"
        importantForAutofill="yes"
      />

      <Input
        label="Email"
        value={data.email}
        onChangeText={(text) => updateData("email", text)}
        placeholder="hello@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        marginBottom="m"
        returnKeyType="next"
        textContentType="emailAddress"
        importantForAutofill="yes"
      />

      <Box position="relative">
        <Input
          label="Password"
          value={data.password}
          onChangeText={(text) => updateData("password", text)}
          placeholder="Your password"
          secureTextEntry={secureTextEntry}
          marginBottom="l"
          returnKeyType="done"
          onSubmitEditing={handleNext}
          textContentType="newPassword"
          importantForAutofill="yes"
        />
        <Pressable
          onPress={() => {
            setSecureTextEntry(!secureTextEntry);
          }}
          style={{
            position: "absolute",
            right: 0,
            top: 0,
            padding: 8,
            zIndex: 1,
          }}
        >
          <Text variant="captionSemiBold">{secureTextEntry ? "Show" : "Hide"}</Text>
        </Pressable>
      </Box>
    </>
  );

  const renderProfileStep = () => (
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
        value={data.age}
        onChangeText={(text) => updateData("age", text.replace(/[^0-9]/g, ""))}
        placeholder="25"
        keyboardType="number-pad"
        marginBottom="m"
        returnKeyType="done"
      />

      <Box marginBottom="l">
        <Text variant="bodySemiBold" marginBottom="s" fontSize={13} color="foreground">
          Gender
        </Text>
        <Box flexDirection="row" gap="s" marginBottom="l">
          {(["male", "female", "other"] as const).map((g) => (
            <Pressable
              key={g}
              onPress={() => {
                updateData("gender", g);
              }}
              style={{ flex: 1 }}
            >
              <Box
                paddingVertical="m"
                alignItems="center"
                borderRadius="m"
                backgroundColor={data.gender === g ? "primary" : "card"}
                borderWidth={1}
                borderColor={data.gender === g ? "primary" : "muted"}
              >
                <Text
                  variant={data.gender === g ? "bodyBold" : "bodyMedium"}
                  color={data.gender === g ? "background" : "mutedForeground"}
                  style={{ textTransform: "capitalize" }}
                >
                  {g}
                </Text>
              </Box>
            </Pressable>
          ))}
        </Box>
      </Box>

      <Select
        label="Region"
        value={data.region}
        onValueChange={(val) => updateData("region", val)}
        options={regions.map((r) => ({ label: r.Name, value: r.Code }))}
        placeholder="Choose your region"
        marginBottom="xxl"
      />
    </>
  );

  const renderPhotosStep = () => (
    <>
      <Box marginBottom="xl">
        <Text variant="header" marginBottom="s">
          Add your photos
        </Text>
        <Text variant="body" color="mutedForeground">
          These photos help Tokio understand your style and body type for better recommendations.
        </Text>
      </Box>

      <Box flexDirection="row" flexWrap="wrap" gap="m" marginBottom="xxl">
        {data.pics.map((pic, i) => (
          <Box key={i} width={100} height={130} position="relative">
            <Image
              source={{ uri: pic }}
              style={{ width: "100%", height: "100%", borderRadius: 4 }}
            />
            <Pressable
              onPress={() => removeImage(i)}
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

        {data.pics.length < 5 && (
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
  );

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
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "padding"}
          style={{ flex: 1 }}
        >
          <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
            <Box
              width="100%"
              maxWidth={450}
              alignSelf="center"
              paddingHorizontal="l"
              paddingVertical="xl"
            >
              {renderStepIndicator()}

              {step === "account" && renderAccountStep()}
              {step === "profile" && renderProfileStep()}
              {step === "photos" && renderPhotosStep()}

              {error && (
                <Box marginBottom="m">
                  <Text variant="caption" color="destructive" textAlign="center">
                    {error}
                  </Text>
                </Box>
              )}

              <Box flexDirection="row" gap="m">
                {step !== "account" && (
                  <Box style={{ flex: 1 }}>
                    <Button label="Back" onPress={handleBack} variant="outline" block />
                  </Box>
                )}
                <Box style={{ flex: 1 }}>
                  <Button
                    label={step === "photos" ? (data.pics.length > 0 ? "Done!" : "Skip") : "Next"}
                    onPress={step === "photos" ? () => handleSubmit() : handleNext}
                    isLoading={loading}
                    variant="primary"
                    block
                  />
                </Box>
              </Box>

              {step === "account" && (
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
              )}

              {step === "account" && (
                <Box marginTop="xl" flexDirection="row" justifyContent="center" alignItems="center">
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
              )}
            </Box>
          </ScrollView>
        </KeyboardAvoidingView>

        <Dialog
          visible={showSkipDialog}
          onClose={() => setShowSkipDialog(false)}
          title="Missing Photos?"
        >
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
            <Button
              label="Add Photos"
              variant="primary"
              onPress={() => setShowSkipDialog(false)}
              block
            />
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
