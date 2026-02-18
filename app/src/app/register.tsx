import React, { useState } from "react";
import { Platform, ScrollView, Pressable, Image, ActivityIndicator, Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as Localization from "expo-localization";
import { z } from "zod";
import { useAuth } from "@/ctx/auth";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UnsupportedRegion } from "@/components/ui/unsupported-region";
import http from "@/utils/http";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { useRegions } from "@/hooks/use-regions";
import { ShadowBox } from "@/components/ui/shadow-box";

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
});

type Step = "account" | "profile" | "photos" | "preferences";

interface OnboardingData {
  name: string;
  email: string;
  password: string;
  age: string;
  gender: "male" | "female" | "other" | "";
  pics: string[];
  likes: string[];
  dislikes: string[];
}

export default function Register() {
  const theme = useTheme<Theme>();
  const { register } = useAuth();
  const { regions, isLoading: regionsLoading } = useRegions();
  const [step, setStep] = useState<Step>("account");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const regionInfo = React.useMemo(() => {
    if (regions.length === 0) return null;

    const locales = Localization.getLocales();
    const firstLocale = locales[0];
    const regionCode = firstLocale?.regionCode;
    const currencyCode = firstLocale?.currencyCode;

    const matched = regions.find((r) => r.Code === currencyCode || r.CountryCode === regionCode);

    return {
      detectedRegion: matched?.Code || currencyCode || regionCode || "Unknown",
      isRegionUnsupported: !matched,
    };
  }, [regions]);

  const [detectedRegionOverride, setDetectedRegionOverride] = useState<string | undefined>();
  const [isRegionUnsupportedOverride, setIsRegionUnsupportedOverride] = useState<boolean | null>(
    null,
  );

  const currentDetectedRegion = detectedRegionOverride || regionInfo?.detectedRegion;
  const currentIsRegionUnsupported =
    isRegionUnsupportedOverride !== null
      ? isRegionUnsupportedOverride
      : (regionInfo?.isRegionUnsupported ?? false);

  const [secureTextEntry, setSecureTextEntry] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [data, setData] = useState<OnboardingData>({
    name: "",
    email: "",
    password: "",
    age: "",
    gender: "",
    pics: [],
    likes: [],
    dislikes: [],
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
      mediaTypes: ["images"],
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
        } as unknown as Blob);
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
      if (!currentDetectedRegion || currentIsRegionUnsupported) {
        setError("Your region is not supported");
        setLoading(false);
        return;
      }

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
        region: currentDetectedRegion,
        pics: data.pics,
        pref: JSON.stringify({
          likes: data.likes,
          dislikes: data.dislikes,
        }),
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
            backgroundColor={i <= currentIndex ? "secondary" : "muted"}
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
        <Box flexDirection="row" gap="s" marginBottom="l">
          {(["male", "female", "other"] as const).map((g) => (
            <Pressable key={g} onPress={() => updateData("gender", g)} style={{ flex: 1 }}>
              <ShadowBox
                padding="none"
                offset={3}
                backgroundColor={data.gender === g ? "primary" : "card"}
                borderColor={data.gender === g ? "primary" : "border"}
                shadowColor={data.gender === g ? "primary" : "shadow"}
              >
                <Box paddingVertical="m" alignItems="center">
                  <Text
                    variant="body"
                    fontWeight="700"
                    color={data.gender === g ? "background" : "foreground"}
                    style={{ textTransform: "capitalize" }}
                  >
                    {g}
                  </Text>
                </Box>
              </ShadowBox>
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
          <Pressable onPress={pickImage} disabled={uploadingImage}>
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

  const preferenceOptions = [
    "Casual",
    "Formal",
    "Streetwear",
    "Vintage",
    "Minimalist",
    "Sporty",
    "Bohemian",
    "Preppy",
    "Punk",
    "Classic",
    "Trendy",
    "Comfortable",
    "Sustainable",
    "Luxury",
    "Affordable",
  ];

  const togglePreference = (type: "likes" | "dislikes", option: string) => {
    setError(null);
    setData((prev) => {
      const current = prev[type];
      const isSelected = current.includes(option);

      if (isSelected) {
        return { ...prev, [type]: current.filter((item) => item !== option) };
      } else {
        const otherType = type === "likes" ? "dislikes" : "likes";
        const otherCurrent = prev[otherType];
        if (otherCurrent.includes(option)) {
          return {
            ...prev,
            [type]: [...current, option],
            [otherType]: otherCurrent.filter((item) => item !== option),
          };
        }
        return { ...prev, [type]: [...current, option] };
      }
    });
  };

  const renderChip = (option: string, type: "likes" | "dislikes") => {
    const isSelected = data[type].includes(option);
    const isInOther =
      type === "likes" ? data.dislikes.includes(option) : data.likes.includes(option);

    let backgroundColor: keyof Theme["colors"] = "muted";
    let borderColor: keyof Theme["colors"] = "border";
    let textColor: keyof Theme["colors"] = "foreground";

    if (isSelected) {
      backgroundColor = type === "likes" ? "primary" : "destructive";
      borderColor = type === "likes" ? "primary" : "destructive";
      textColor = "background";
    } else if (isInOther) {
      backgroundColor = "muted";
      borderColor = "muted";
      textColor = "mutedForeground";
    }

    return (
      <Pressable key={option} onPress={() => togglePreference(type, option)}>
        <Box
          paddingHorizontal="m"
          paddingVertical="s"
          borderRadius="full"
          borderWidth={2}
          borderColor={borderColor}
          backgroundColor={backgroundColor}
          marginRight="s"
          marginBottom="s"
        >
          <Text variant="body" color={textColor} fontWeight={isSelected ? "700" : "400"}>
            {option}
          </Text>
        </Box>
      </Pressable>
    );
  };

  const renderPreferencesStep = () => (
    <>
      <Box marginBottom="xl">
        <Text variant="header" marginBottom="s">
          Your style preferences
        </Text>
        <Text variant="body" color="mutedForeground">
          Tap to select what you like and dislike
        </Text>
      </Box>

      <Box marginBottom="l">
        <Text variant="body" marginBottom="s" fontWeight="700">
          I Like
        </Text>
        <Box flexDirection="row" flexWrap="wrap">
          {preferenceOptions.map((option) => renderChip(option, "likes"))}
        </Box>
      </Box>

      <Box marginBottom="xxl">
        <Text variant="body" marginBottom="s" fontWeight="700">
          I Dislike
        </Text>
        <Box flexDirection="row" flexWrap="wrap">
          {preferenceOptions.map((option) => renderChip(option, "dislikes"))}
        </Box>
      </Box>
    </>
  );

  if (currentIsRegionUnsupported) {
    return (
      <UnsupportedRegion
        detectedRegion={currentDetectedRegion}
        regions={regions}
        onRegionSelect={(code) => {
          setDetectedRegionOverride(code);
          setIsRegionUnsupportedOverride(false);
        }}
        onBack={() => {
          setIsRegionUnsupportedOverride(false);
          router.back();
        }}
      />
    );
  }

  // If regions are still loading and we don't have them in cache yet,
  // show a simple loading state to avoid UI jump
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
                    <Button label="Back" onPress={handleBack} variant="outline" block />
                  </Box>
                )}
                <Box style={{ flex: 1 }}>
                  <Button
                    label={step === "preferences" ? "Complete" : "Next"}
                    onPress={step === "preferences" ? handleSubmit : handleNext}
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
                      variant="caption"
                      color="primary"
                      fontWeight="700"
                      onPress={() => Linking.openURL("https://trytokio.in/tos")}
                    >
                      Terms
                    </Text>
                    {" and "}
                    <Text
                      variant="caption"
                      color="primary"
                      fontWeight="700"
                      onPress={() => Linking.openURL("https://trytokio.in/privacy-policy")}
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
    </SafeAreaView>
  );
}
