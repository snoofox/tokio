import React, { ReactNode } from "react";
import { ActivityIndicator, Pressable } from "react-native";
import { Box, Text } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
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

interface ErrorProps {
  svg: React.ReactNode;
  title: string;
  message: string;
  action?: { label: string; onPress: () => void };
  inline?: boolean;
  showBack?: boolean;
}

function Error({ svg, title, message, action, inline, showBack }: ErrorProps) {
  const theme = useTheme<Theme>();

  return (
    <Box
      flex={inline ? undefined : 1}
      backgroundColor="background"
      padding={inline ? "xl" : undefined}
      alignItems="center"
      justifyContent="center"
    >
      {!inline && showBack && (
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/home"))}
          style={{
            padding: 16,
            alignSelf: "flex-start",
            position: "absolute",
            top: 0,
            left: 0,
            zIndex: 10,
          }}
        >
          <Ionicons name="arrow-back" size={24} color={theme.colors.foreground} />
        </Pressable>
      )}
      <Box
        flex={inline ? undefined : 1}
        justifyContent="center"
        alignItems="center"
        padding="xl"
        width="100%"
      >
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
  );
}

function Loader({ inline }: { inline?: boolean }) {
  return (
    <Box
      flex={inline ? undefined : 1}
      justifyContent="center"
      alignItems="center"
      backgroundColor="background"
      padding={inline ? "xl" : undefined}
    >
      <ActivityIndicator testID="loader" />
    </Box>
  );
}

export default function Await<T>({
  state,
  fallback,
  children,
  inline,
  showBack,
}: {
  state: Pick<
    UseQueryResult<T, AnyError>,
    "isPending" | "isSuccess" | "error" | "refetch" | "data"
  >;
  fallback?: ReactNode;
  children: ReactNode | ((data: T) => ReactNode);
  inline?: boolean;
  showBack?: boolean;
}) {
  const { isPending, isSuccess, error, refetch, data } = state;
  if (isPending) return fallback || <Loader inline={inline} />;
  if (error?.type === "not_found")
    return (
      <Error
        svg={<NotFoundSvg width={200} height={200} />}
        title="Not Found"
        message="The page you're looking for doesn't exist."
        inline={inline}
        showBack={showBack}
      />
    );
  if (error?.type === "network")
    return (
      <Error
        svg={<ConnectionLostSvg width={200} height={200} />}
        title="Connection Lost"
        message="Please check your internet connection."
        action={{ label: "Try again", onPress: refetch }}
        inline={inline}
        showBack={showBack}
      />
    );
  if (error?.type === "unauthorized" || error?.type === "forbidden")
    return (
      <Error
        svg={<AccessDeniedSvg width={200} height={200} />}
        title="Session Expired"
        message="Your session has expired."
        action={{ label: "Try again", onPress: refetch }}
        inline={inline}
        showBack={showBack}
      />
    );
  if (error?.type === "timeout")
    return (
      <Error
        svg={<ServerDownSvg width={200} height={200} />}
        title="Request Timeout"
        message="The server took too long to respond. Please try again."
        action={{ label: "Try again", onPress: refetch }}
        inline={inline}
        showBack={showBack}
      />
    );
  if (error?.type === "server")
    return (
      <Error
        svg={<ServerDownSvg width={200} height={200} />}
        title="Something went wrong"
        message="We couldn't load the data."
        action={{ label: "Try again", onPress: refetch }}
        inline={inline}
        showBack={showBack}
      />
    );
  if (!isSuccess)
    return (
      <Error
        svg={<FilesMissingSvg width={200} height={200} />}
        title="Something went wrong"
        message="An unexpected error occurred."
        action={{ label: "Try again", onPress: refetch }}
        inline={inline}
        showBack={showBack}
      />
    );
  return <>{typeof children === "function" ? children(data as T) : children}</>;
}
