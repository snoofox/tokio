import React, { useState } from "react";
import {
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  Pressable,
  Image,
  ActivityIndicator,
} from "react-native";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { z } from "zod";
import { useAuth } from "@/ctx/auth";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import http from "@/utils/http";
import { BASE_URL } from "@/utils/cfg";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";

const accountSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(30, "Name must be at most 30 characters"),
  email: z.email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const profileSchema = z.object({
  age: z.number().min(13, "Must be at least 13").max(120, "Invalid age"),
  gender: z.enum(["male", "female", "other"], { message: "Gender is required" }),
});

type Step = "account" | "profile" | "photos" | "preferences";

interface OnboardingData {
  name: string;
  email: string;
  password: string;
  age: string;
  gender: "male" | "female" | "other" | "";
  pics: string[];
  pref: string;
}

export default function Register() {
  const theme = useTheme<Theme>();
  const { register } = useAuth();
  const [step, setStep] = useState<Step>("account");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secureTextEntry, setSecureTextEntry] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [data, setData] = useState<OnboardingData>({
    name: "",
    email: "",
    password: "",
    age: "",
    gender: "",
    pics: [],
    pref: "",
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

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 4],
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
      const formData = new FormData();

      if (Platform.OS === "web") {
        const response = await fetch(uri);
        const blob = await response.blob();
        console.log("Blob size:", blob.size, "type:", blob.type);

        const ext = blob.type === "image/png" ? ".png" : ".jpg";
        const filename = `photo${ext}`;

        formData.append("image", blob, filename);
      } else {
        const filename = uri.split("/").pop() || "photo.jpg";
        formData.append("image", {
          uri,
          name: filename,
          type: "image/jpeg",
        } as any);
      }

      const response = await http.post("/auth/upload", formData);

      updateData("pics", [...data.pics, response.data.path]);
    } catch (error) {
      const err = error as { response?: { data?: { error?: string } }; message?: string };
      console.error("Upload error:", err);
      setError(err.response?.data?.error || "Failed to upload image");
    } finally {
      setUploadingImage(false);
    }
  };

  const removeImage = (index: number) => {
    updateData(
      "pics",
      data.pics.filter((_, i) => i !== index)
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
        age: ageNum,
        gender: data.gender,
      });
      if (!result.success) {
        setError(result.error.issues[0].message);
        return;
      }
      setStep("photos");
    } else if (step === "photos") {
      if (data.pics.length === 0) {
        setError("Please upload at least one photo");
        return;
      }
      setStep("preferences");
    }
  };

  const handleBack = () => {
    setError(null);
    if (step === "profile") setStep("account");
    else if (step === "photos") setStep("profile");
    else if (step === "preferences") setStep("photos");
  };

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);

    try {
      const resp = await register({
        name: data.name,
        email: data.email,
        password: data.password,
        age: parseInt(data.age),
        gender: data.gender,
        pics: data.pics,
        pref: data.pref || "{}",
      });

      if (!resp.ok) {
        setError(resp.error || "Registration failed");
        setLoading(false);
        return;
      }

      router.replace("/(tabs)/home");
    } catch (error) {
      const err = error as { response?: { data?: { error?: string; errors?: Record<string, string> } }; message?: string };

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
    const steps: Step[] = ["account", "profile", "photos", "preferences"];
    const currentIndex = steps.indexOf(step);

    return (
      <Box flexDirection="row" gap="s" marginBottom="xl">
        {steps.map((s, i) => (
          <Box
            key={s}
            flex={1}
            height={4}
            borderRadius="s"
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
          Let's start with your basic information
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
        />
        <Pressable
          onPress={() => setSecureTextEntry(!secureTextEntry)}
          style={{
            position: "absolute",
            right: 0,
            top: 0,
            padding: 8,
            zIndex: 1,
          }}
        >
          <Text variant="caption" fontWeight="600">
            {secureTextEntry ? "Show" : "Hide"}
          </Text>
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

      <Box marginBottom="xxl">
        <Text variant="body" marginBottom="s" fontWeight="700">
          Gender
        </Text>
        <Box flexDirection="row" gap="s">
          {(["male", "female", "other"] as const).map((g) => (
            <Pressable
              key={g}
              onPress={() => updateData("gender", g)}
              style={{ flex: 1 }}
            >
              <Box
                borderWidth={3}
                borderColor={data.gender === g ? "primary" : "border"}
                borderRadius="s"
                backgroundColor={data.gender === g ? "primary" : "card"}
                paddingVertical="m"
                alignItems="center"
                style={{
                  shadowColor: data.gender === g ? theme.colors.primary : theme.colors.shadow,
                  shadowOffset: { width: 3, height: 3 },
                  shadowOpacity: 1,
                  shadowRadius: 0,
                }}
              >
                <Text
                  variant="body"
                  fontWeight="700"
                  color={data.gender === g ? "background" : "foreground"}
                  style={{ textTransform: "capitalize" }}
                >
                  {g}
                </Text>
              </Box>
            </Pressable>
          ))}
        </Box>
      </Box>
    </>
  );

  const renderPhotosStep = () => (
    <>
      <Box marginBottom="xl">
        <Text variant="header" marginBottom="s">
          Add your photos
        </Text>
        <Text variant="body" color="mutedForeground">
          Upload 1-5 photos from different angles
        </Text>
      </Box>

      <Box flexDirection="row" flexWrap="wrap" gap="m" marginBottom="xxl">
        {data.pics.map((pic, i) => (
          <Box key={i} width={100} height={130} position="relative">
            <Image
              source={{ uri: pic }}
              style={{ width: "100%", height: "100%", borderRadius: 8 }}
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
          <Pressable
            onPress={pickImage}
            disabled={uploadingImage}
            testID="add-photo-button"
            accessibilityRole="button"
            accessibilityLabel="Add photo"
          >
            <Box
              width={100}
              height={130}
              borderWidth={3}
              borderColor="border"
              borderRadius="s"
              borderStyle="dashed"
              backgroundColor="muted"
              alignItems="center"
              justifyContent="center"
            >
              {uploadingImage ? (
                <ActivityIndicator color={theme.colors.primary} />
              ) : (
                <Ionicons name="add" size={32} color={theme.colors.mutedForeground} />
              )}
            </Box>
          </Pressable>
        )}
      </Box>
    </>
  );

  const renderPreferencesStep = () => (
    <>
      <Box marginBottom="xl">
        <Text variant="header" marginBottom="s">
          Your style preferences
        </Text>
        <Text variant="body" color="mutedForeground">
          Tell us about your fashion preferences (optional)
        </Text>
      </Box>

      <Box marginBottom="l">
        <Input
          label="Preferences"
          value={data.pref}
          onChangeText={(text) => updateData("pref", text)}
          placeholder="e.g., casual, streetwear, formal..."
          multiline
          numberOfLines={4}
        />
      </Box>
    </>
  );

  return (
    <Box flex={1} backgroundColor="background">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
        >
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
            {step === "preferences" && renderPreferencesStep()}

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
                  <Button
                    label="Back"
                    onPress={handleBack}
                    variant="outline"
                    block
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                  />
                </Box>
              )}
              <Box style={{ flex: 1 }}>
                <Button
                  label={step === "preferences" ? "Complete" : "Next"}
                  onPress={step === "preferences" ? handleSubmit : handleNext}
                  isLoading={loading}
                  variant="primary"
                  block
                  accessibilityRole="button"
                  accessibilityLabel={step === "preferences" ? "Complete" : "Next"}
                />
              </Box>
            </Box>

            {step === "account" && (
              <Box
                marginTop="xxl"
                flexDirection="row"
                justifyContent="center"
                alignItems="center"
              >
                <Text variant="body" color="mutedForeground">
                  Already have an account?{" "}
                </Text>
                <Button
                  label="Sign In"
                  variant="ghost"
                  onPress={() => router.push("/login")}
                  paddingHorizontal="none"
                  paddingVertical="none"
                />
              </Box>
            )}
          </Box>
        </ScrollView>
      </KeyboardAvoidingView>
    </Box>
  );
}
