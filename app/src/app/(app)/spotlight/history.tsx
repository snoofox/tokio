import React, { useCallback } from "react";
import { FlatList, TouchableOpacity, RefreshControl, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { Box, Text } from "@/components/ui/primitives";
import http from "@/libs/http";
import { AGENT_URL } from "@/utils/cfg";
import { router } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Shimmer } from "@/components/ui/shimmer";
import { ErrorHandler } from "@/components/errors";
import { DesktopContainer } from "@/components/ui/container";
import { ScreenHeader } from "@/components/ui/header";
import { toast } from "@/libs/toast";

interface Conversation {
  id: string;
  title: string;
  createdAt: string;
}

export default function HistoryScreen() {
  const theme = useTheme<Theme>();
  const queryClient = useQueryClient();

  const {
    data: conversations,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery<Conversation[]>({
    queryKey: ["chat-threads"],
    queryFn: async () => (await http.get(`${AGENT_URL}/api/chat/threads`)).data,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => http.delete(`${AGENT_URL}/api/chat/threads/${id}`),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["chat-threads"] });
      const previousConversations = queryClient.getQueryData<Conversation[]>(["chat-threads"]);
      queryClient.setQueryData<Conversation[]>(["chat-threads"], (old) =>
        old?.filter((c) => c.id !== id),
      );
      return { previousConversations };
    },
    onError: (err, id, context) => {
      queryClient.setQueryData(["chat-threads"], context?.previousConversations);
      toast.error("Failed to delete conversation.");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-threads"] });
    },
  });

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const handleDelete = (id: string) => {
    deleteMutation.mutate(id);
  };

  const renderItem = ({ item }: { item: Conversation }) => (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => router.push(`/spotlight?threadId=${item.id}`)}
    >
      <Box
        marginHorizontal="l"
        marginVertical="xs"
        backgroundColor="card"
        padding="m"
        flexDirection="row"
        alignItems="center"
        borderRadius="l"
        borderWidth={1}
        borderColor="muted"
      >
        <Box
          width={42}
          height={42}
          borderRadius="m"
          backgroundColor="accent"
          alignItems="center"
          justifyContent="center"
          marginRight="m"
        >
          <MaterialIcons name="auto-awesome" size={18} color={theme.colors.primary} />
        </Box>

        <Box flex={1}>
          <Text variant="bodyBold" fontSize={15} numberOfLines={1}>
            {item.title || `Session #${item.id.slice(0, 8)}`}
          </Text>
          <Text variant="caption" color="mutedForeground" fontSize={11} style={{ marginTop: 2 }}>
            {new Date(item.createdAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            })}{" "}
            •{" "}
            {new Date(item.createdAt).toLocaleTimeString(undefined, {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
        </Box>

        <Box flexDirection="row" alignItems="center" gap="s">
          <TouchableOpacity
            onPress={() => handleDelete(item.id)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <MaterialIcons
              name="close"
              size={18}
              color={theme.colors.mutedForeground}
              opacity={0.5}
            />
          </TouchableOpacity>
          <MaterialIcons name="chevron-right" size={20} color={theme.colors.mutedForeground} />
        </Box>
      </Box>
    </TouchableOpacity>
  );

  if (isLoading) {
    return <Skeleton />;
  }

  if (error) {
    return <ErrorHandler error={error} onRetry={() => refetch()} />;
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "bottom"]}
    >
      <DesktopContainer>
        <ScreenHeader title="History" showBackButton />
        <Box flex={1} backgroundColor="background">
          <FlatList
            data={conversations}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={onRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
            ListEmptyComponent={
              !isLoading ? (
                <Box paddingVertical="xxl" alignItems="center" px="xl">
                  <Box
                    width={56}
                    height={56}
                    borderRadius="full"
                    backgroundColor="accent"
                    alignItems="center"
                    justifyContent="center"
                    marginBottom="m"
                  >
                    <MaterialIcons name="history" size={28} color={theme.colors.mutedForeground} />
                  </Box>
                  <Text variant="bodyBold" color="mutedForeground">
                    No sessions yet
                  </Text>
                </Box>
              ) : null
            }
          />
        </Box>
      </DesktopContainer>
    </SafeAreaView>
  );
}

function Skeleton() {
  const theme = useTheme<Theme>();

  return (
    <Box flex={1} backgroundColor="background" testID="history-skeleton">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
      >
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Box
            key={i}
            backgroundColor="card"
            marginHorizontal="m"
            marginVertical="xs"
            padding="m"
            borderRadius="m"
            flexDirection="row"
            alignItems="center"
            borderWidth={0}
            borderColor="transparent"
          >
            <Shimmer width={40} height={40} borderRadius={20} style={{ marginRight: 16 }} />

            <Box flex={1}>
              <Shimmer height={16} width="60%" style={{ marginBottom: 8 }} />
              <Shimmer height={12} width="40%" />
            </Box>

            <Shimmer width={22} height={22} borderRadius={4} />
          </Box>
        ))}
      </ScrollView>
    </Box>
  );
}
