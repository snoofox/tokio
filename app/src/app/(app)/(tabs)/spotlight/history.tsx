import React, { useCallback } from "react";
import { FlatList, TouchableOpacity, Alert, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { Box, Text } from "@/components/ui/primitives";
import http from "@/utils/http";
import { router } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import HistorySkeleton from "@/components/skeletons/history-skeleton";
import { ErrorHandler } from "@/components/errors";

interface Conversation {
  id: number;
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
    queryKey: ["/api/conversations"],
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => http.delete(`/api/conversations/${id}`),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["/api/conversations"] });
      const previousConversations = queryClient.getQueryData<Conversation[]>([
        "/api/conversations",
      ]);
      queryClient.setQueryData<Conversation[]>(["/api/conversations"], (old) =>
        old?.filter((c) => c.id !== id),
      );
      return { previousConversations };
    },
    onError: (err, id, context) => {
      queryClient.setQueryData(["/api/conversations"], context?.previousConversations);
      Alert.alert("Error", "Failed to delete conversation.");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
    },
  });

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const handleDelete = (id: number) => {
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
          <Text variant="body" fontWeight="700" fontSize={15} numberOfLines={1}>
            {item.title || `Session #${item.id}`}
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
    return <HistorySkeleton />;
  }

  if (error) {
    return <ErrorHandler error={error} onRetry={() => refetch()} />;
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "bottom"]}
    >
      <Box flex={1} backgroundColor="background">
        <Box paddingHorizontal="l" paddingTop="l" paddingBottom="m">
          <Text variant="subheader" fontSize={22} fontWeight="800">
            History
          </Text>
          <Text variant="caption" color="mutedForeground" marginTop="xs">
            Your personal styling archive
          </Text>
        </Box>

        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id.toString()}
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
                <Text variant="body" fontWeight="700" color="mutedForeground">
                  No sessions yet
                </Text>
              </Box>
            ) : null
          }
        />
      </Box>
    </SafeAreaView>
  );
}
