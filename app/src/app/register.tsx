import React, { useState } from "react";
import {
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  Pressable,
} from "react-native";
import { router } from "expo-router";
import { z } from "zod";
import { useAuth } from "@/ctx/auth";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const registerSchema = z.object({
  name: z.string().min(1, "Full Name is required"),
  email: z.email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export default function Register() {
  const { register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secureTextEntry, setSecureTextEntry] = useState(true);

  const onRegister = async () => {
    setError(null);

    const result = registerSchema.safeParse({ name, email, password });

    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }

    setLoading(true);

    const resp = await register({ name, email, password });
    if (!resp.ok) {
      setError(resp.error || "An error occurred during registration");
      setLoading(false);
      return;
    }

    setLoading(false);
    router.replace("/(tabs)/home");
  };

  return (
    <Box flex={1} backgroundColor="background">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}
          showsVerticalScrollIndicator={false}
        >
          <Box
            width="100%"
            maxWidth={450}
            alignSelf="center"
            paddingHorizontal="l"
            paddingVertical="xl"
          >
            <Box
              marginBottom="xl"
              padding="l"
              backgroundColor="card"
              borderWidth={3}
              borderColor="border"
              borderRadius="m"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 4, height: 4 },
                shadowOpacity: 1,
                shadowRadius: 0,
                elevation: 4,
              }}
            >
              <Text variant="header" marginBottom="s">
                Create an account
              </Text>
              <Text variant="body" color="mutedForeground">
                Please enter your details to sign up.
              </Text>
            </Box>

            <Box>
              <Input
                label="Full Name"
                value={name}
                onChangeText={(text) => {
                  setError(null);
                  setName(text);
                }}
                placeholder="John Doe"
                autoCapitalize="words"
                marginBottom="m"
                returnKeyType="next"
              />

              <Input
                label="Email"
                value={email}
                onChangeText={(text) => {
                  setError(null);
                  setEmail(text);
                }}
                placeholder="hello@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                marginBottom="m"
                returnKeyType="next"
              />

              <Box position="relative">
                <Input
                  label="Password"
                  value={password}
                  onChangeText={(text) => {
                    setError(null);
                    setPassword(text);
                  }}
                  placeholder="Your password"
                  secureTextEntry={secureTextEntry}
                  marginBottom="l"
                  returnKeyType="done"
                  onSubmitEditing={onRegister}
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

              {error && (
                <Box marginBottom="m">
                  <Text variant="caption" color="destructive" textAlign="center">
                    {error}
                  </Text>
                </Box>
              )}

              <Button
                label="Sign Up"
                onPress={onRegister}
                isLoading={loading}
                block
                variant="primary"
                marginBottom="m"
              />
            </Box>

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
          </Box>
        </ScrollView>
      </KeyboardAvoidingView>
    </Box>
  );
}
