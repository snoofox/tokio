import React, { useState } from "react";
import { Platform, ScrollView, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { User, TokenPair } from "@/types/auth";
import { useTheme } from "@shopify/restyle";
import { useMutation } from "@tanstack/react-query";
import { useAuth } from "@/ctx/auth";
import { AxiosError, isAxiosError } from "axios";
import { queryClient } from "@/libs/query";
import { router, Link } from "expo-router";
import { toast } from "@/libs/toast";
import { Theme } from "@/theme";
import http from "@/libs/http";
import { z } from "zod";
import { GoogleButton } from "@/components/auth/GoogleButton";

const loginSchema = z.object({
  email: z.email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type LoginResponse = { tokens: TokenPair; user: User };
type LoginError =
  | { type: "validation"; fields: Record<string, string[]> }
  | { type: "server"; message: string }
  | { type: "network" };

export default function Login() {
  const theme = useTheme<Theme>();
  const { authenticate } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [secureTextEntry, setSecureTextEntry] = useState(true);

  const googleMutate = useMutation<LoginResponse, LoginError, string>({
    mutationFn: async (token: string) => {
      try {
        const { data: tokens } = await http.post<TokenPair>(
          "/auth/oauth/google/callback",
          { token },
          {
            skipAuthRefresh: true,
          },
        );
        const { data: user } = await http.get<User>("/auth/me", {
          headers: { Authorization: `Bearer ${tokens.access}` },
          skipAuthRefresh: true,
        });
        return { tokens, user };
      } catch (err: unknown) {
        if (isAxiosError(err)) {
          if (!err.response) throw { type: "network" } satisfies LoginError;
          if (err.response.status === 422 && err.response.data?.error === "registration_required") {
            router.push({ pathname: "/register", params: { googleToken: token } });
            throw { type: "server", message: "" };
          }
        }
        const axiosErr = err as AxiosError<{ error: string }>;
        const msg = axiosErr.response?.data?.error || "Google Sign-In failed";
        throw { type: "server", message: msg } satisfies LoginError;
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

  const { mutate, isPending, error } = useMutation<LoginResponse, LoginError>({
    mutationFn: async () => {
      const result = loginSchema.safeParse({ email, password });
      if (!result.success) {
        throw {
          type: "validation",
          fields: z.flattenError(result.error).fieldErrors,
        } satisfies LoginError;
      }

      try {
        const { data: tokens } = await http.post<TokenPair>("/auth/login", result.data, {
          skipAuthRefresh: true,
        });
        const { data: user } = await http.get<User>("/auth/me", {
          headers: { Authorization: `Bearer ${tokens.access}` },
          skipAuthRefresh: true,
        });
        return { tokens, user };
      } catch (err: unknown) {
        if (isAxiosError(err) && !err.response) {
          throw { type: "network" } satisfies LoginError;
        }

        const axiosErr = err as AxiosError<{ error: string }>;
        const msg = axiosErr.response?.data?.error || "Something went wrong";
        throw { type: "server", message: msg } satisfies LoginError;
      }
    },
    onSuccess: ({ tokens, user }) => {
      authenticate(tokens);
      queryClient.setQueryData(["/auth/me"], user);
      router.replace(user.Verified ? "/(tabs)/home" : "/verify");
    },
    onError: (err) => {
      if (err.type === "network") {
        toast.error("No internet. Check your connection.");
      }
    },
  });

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
              <Box marginBottom="xl" padding="l">
                <Text variant="header" marginBottom="s">
                  Welcome back
                </Text>
                <Text variant="body" color="mutedForeground">
                  Log in to continue.
                </Text>
              </Box>

              <Box>
                <Input
                  label="Email"
                  value={email}
                  onChangeText={(text) => setEmail(text)}
                  placeholder="hello@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  marginBottom="m"
                  returnKeyType="next"
                  textContentType="emailAddress"
                  importantForAutofill="yes"
                  testID="email-input"
                  error={error?.type === "validation" ? error.fields?.email : undefined}
                />

                <Box position="relative">
                  <Input
                    label="Password"
                    value={password}
                    onChangeText={(text) => setPassword(text)}
                    placeholder="••••••••"
                    secureTextEntry={secureTextEntry}
                    marginBottom="l"
                    returnKeyType="done"
                    onSubmitEditing={() => mutate()}
                    textContentType="password"
                    importantForAutofill="yes"
                    testID="password-input"
                    error={error?.type === "validation" ? error.fields?.password : undefined}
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
                  <Link href="/forgot" asChild>
                    <Pressable style={{ alignSelf: "flex-end", marginTop: -8, marginBottom: 16 }}>
                      <Text variant="caption" color="mutedForeground">
                        Forgot password?
                      </Text>
                    </Pressable>
                  </Link>
                </Box>

                {error?.type === "server" && (
                  <Box marginBottom="m">
                    <Text variant="caption" color="destructive" textAlign="center">
                      {error?.message}
                    </Text>
                  </Box>
                )}

                <Button
                  label="Log In"
                  onPress={mutate}
                  isLoading={isPending}
                  block
                  variant="primary"
                  testID="login-button"
                />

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
              </Box>

              <Box marginTop="xl" flexDirection="row" justifyContent="center" alignItems="center">
                <Text variant="body" color="mutedForeground">
                  Don&apos;t have an account?{" "}
                </Text>
                <Link href="/register" asChild>
                  <Button
                    label="Sign Up"
                    variant="link"
                    paddingHorizontal="none"
                    paddingVertical="none"
                  />
                </Link>
              </Box>
            </Box>
          </ScrollView>
        </KeyboardAvoidingView>
      </Box>
    </SafeAreaView>
  );
}
