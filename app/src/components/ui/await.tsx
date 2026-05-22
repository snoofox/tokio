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
  inline?: boolean;
}

function ScreenWrapper({ children, inline }: { children: ReactNode; inline?: boolean }) {
  const theme = useTheme<Theme>();
  if (inline) return <>{children}</>;
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["top", "bottom", "left", "right"]}
    >
      {children}
    </SafeAreaView>
  );
}

function ErrorScreen({ svg, title, message, action, inline }: ErrorScreenProps) {
  const theme = useTheme<Theme>();

  return (
    <ScreenWrapper inline={inline}>
      <Box flex={1} backgroundColor="background">
        {!inline && (
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/home"))}
            style={{ padding: 16, alignSelf: "flex-start" }}
          >
            <Ionicons name="arrow-back" size={24} color={theme.colors.foreground} />
          </Pressable>
        )}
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
    </ScreenWrapper>
  );
}

function Loader({ inline }: { inline?: boolean }) {
  return (
    <ScreenWrapper inline={inline}>
      <Box flex={1} justifyContent="center" alignItems="center" backgroundColor="background">
        <ActivityIndicator />
      </Box>
    </ScreenWrapper>
  );
}

export default function Await<T>({
  state,
  fallback,
  inline,
  children,
}: {
  state: Pick<
    UseQueryResult<T, AnyError>,
    "isPending" | "isSuccess" | "error" | "refetch" | "data"
  >;
  fallback?: ReactNode;
  inline?: boolean;
  children: ReactNode | ((data: T) => ReactNode);
}) {
  const { isPending, isSuccess, error, refetch, data } = state;
  if (isPending) return fallback || <Loader inline={inline} />;
  if (error?.type === "not_found")
    return (
      <ErrorScreen
        inline={inline}
        svg={<NotFoundSvg width={200} height={200} />}
        title="Not Found"
        message="The page you're looking for doesn't exist."
      />
    );
  if (error?.type === "network")
    return (
      <ErrorScreen
        inline={inline}
        svg={<ConnectionLostSvg width={200} height={200} />}
        title="Connection Lost"
        message="Please check your internet connection."
        action={{ label: "Try again", onPress: refetch }}
      />
    );
  if (error?.type === "unauthorized")
    return (
      <ErrorScreen
        inline={inline}
        svg={<AccessDeniedSvg width={200} height={200} />}
        title="Session Expired"
        message="Your session has expired."
        action={{ label: "Try again", onPress: refetch }}
      />
    );
  if (error?.type === "server")
    return (
      <ErrorScreen
        inline={inline}
        svg={<ServerDownSvg width={200} height={200} />}
        title="Something went wrong"
        message="We couldn't load the data."
        action={{ label: "Try again", onPress: refetch }}
      />
    );
  if (!isSuccess)
    return (
      <ErrorScreen
        inline={inline}
        svg={<FilesMissingSvg width={200} height={200} />}
        title="Session Expired"
        message="An unexpected error occurred."
        action={{ label: "Try again", onPress: refetch }}
      />
    );
  return <>{typeof children === "function" ? children(data as T) : children}</>;
}
