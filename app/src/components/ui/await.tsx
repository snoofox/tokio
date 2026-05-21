import React, { ReactNode } from "react";
import { ActivityIndicator, Pressable } from "react-native";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { SafeAreaView } from "react-native-safe-area-context";
import { UseQueryResult } from "@tanstack/react-query";
import ConnectionLostSvg from "@/assets/svg/undraw_connection-lost_am29.svg";
import AccessDeniedSvg from "@/assets/svg/undraw_access-denied_krem.svg";
import FilesMissingSvg from "@/assets/svg/undraw_files-missing_ntwe.svg";
import ServerDownSvg from "@/assets/svg/undraw_server-down_lxs9.svg";
import NotFoundSvg from "@/assets/svg/undraw_not-found_6bgl.svg";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";

type AnyError = { type: string; message?: string };

interface ErrorScreenProps {
  svg: React.ReactNode;
  title: string;
  message: string;
  action?: { label: string; onPress: () => void };
}

function ErrorScreen({ svg, title, message, action }: ErrorScreenProps) {
  const theme = useTheme<Theme>();
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "bottom", "left", "right"]}
    >
      <Box flex={1} backgroundColor="background">
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/home"))}
          style={{ padding: 16, alignSelf: "flex-start" }}
        >
          <Ionicons name="arrow-back" size={24} color={theme.colors.foreground} />
        </Pressable>
        <Box flex={1} justifyContent="center" alignItems="center" padding="xl">
          {svg}
          <Text variant="header" textAlign="center" marginTop="xl">
            {title}
          </Text>
          <Text
            variant="body"
            color="mutedForeground"
            marginTop="s"
            textAlign="center"
            paddingHorizontal="xl"
          >
            {message}
          </Text>
          {action && (
            <Box marginTop="xl" width="100%" maxWidth={300}>
              <Button onPress={action.onPress} label={action.label} block />
            </Box>
          )}
        </Box>
      </Box>
    </SafeAreaView>
  );
}

function Loader() {
  const theme = useTheme<Theme>();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Box flex={1} justifyContent="center" alignItems="center">
        <ActivityIndicator />
      </Box>
    </SafeAreaView>
  );
}

export default function Await({
  state,
  fallback = <Loader />,
  children,
}: {
  state: Pick<UseQueryResult<unknown, AnyError>, "isPending" | "isSuccess" | "error" | "refetch">;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { isPending, isSuccess, error, refetch } = state;
  if (isPending) return fallback;
  if (error?.type === "not_found")
    return (
      <ErrorScreen
        svg={<NotFoundSvg width={200} height={200} />}
        title="Not Found"
        message="The page you're looking for doesn't exist."
      />
    );
  if (error?.type === "network")
    return (
      <ErrorScreen
        svg={<ConnectionLostSvg width={200} height={200} />}
        title="Connection Lost"
        message="Please check your internet connection."
        action={{ label: "Try again", onPress: refetch }}
      />
    );
  if (error?.type === "unauthorized")
    return (
      <ErrorScreen
        svg={<AccessDeniedSvg width={200} height={200} />}
        title="Session Expired"
        message="Your session has expired."
        action={{ label: "Try again", onPress: refetch }}
      />
    );
  if (error?.type === "server")
    return (
      <ErrorScreen
        svg={<ServerDownSvg width={200} height={200} />}
        title="Something went wrong"
        message="We couldn't load the data."
        action={{ label: "Try again", onPress: refetch }}
      />
    );
  if (!isSuccess)
    return (
      <ErrorScreen
        svg={<FilesMissingSvg width={200} height={200} />}
        title="Session Expired"
        message="An unexpected error occurred."
        action={{ label: "Try again", onPress: refetch }}
      />
    );
  return <>{children}</>;
}
