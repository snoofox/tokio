import React, { useCallback } from "react";
import { FlatList, TouchableOpacity, Alert, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { Box, Text } from "@/components/ui/primitives";
import http from "@/utils/http";
import { router } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import useSWR from "swr";
import HistorySkeleton from "@/components/skeletons/history-skeleton";
import { ErrorHandler } from "@/components/errors";
import { ShadowBox } from "@/components/ui/shadow-box";

interface Conversation {
  id: number;
  title: string;
  createdAt: string;
}

export default function HistoryScreen() {
  const theme = useTheme<Theme>();

  const {
    data: conversations,
    isLoading,
    isValidating,
    error,
    mutate,
  } = useSWR<Conversation[]>("/api/conversations", (url: string) =>
    http.get(url).then((res) => res.data),
  );

  const onRefresh = useCallback(() => {
    mutate();
  }, [mutate]);

  const handleDelete = async (id: number) => {
    try {
      await http.delete(`/api/conversations/${id}`);
      mutate(
        conversations?.filter((c) => c.id !== id),
        false,
      );
    } catch {
      Alert.alert("Error", "Failed to delete conversation.");
    }
  };

  const renderItem = ({ item }: { item: Conversation }) => (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => router.push(`/spotlight?threadId=${item.id}`)}
    >
      <Box marginHorizontal="m" marginVertical="s">
        <ShadowBox padding="none" offset={3}>
          <Box backgroundColor="card" padding="m" flexDirection="row" alignItems="center">
            <Box
              width={40}
              height={40}
              borderRadius="full"
              backgroundColor="accent"
              alignItems="center"
              justifyContent="center"
              marginRight="m"
              borderWidth={2}
              borderColor="border"
            >
              <MaterialIcons name="chat-bubble-outline" size={20} color={theme.colors.primary} />
            </Box>

            <Box flex={1}>
              <Text variant="body" fontWeight="700" numberOfLines={1}>
                {item.title || `Conversation #${item.id}`}
              </Text>
              <Text variant="caption" color="mutedForeground" marginTop="xs">
                {new Date(item.createdAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </Text>
            </Box>

            <TouchableOpacity
              onPress={() => handleDelete(item.id)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Box padding="s">
                <MaterialIcons name="delete-outline" size={22} color={theme.colors.destructive} />
              </Box>
            </TouchableOpacity>
          </Box>
        </ShadowBox>
      </Box>
    </TouchableOpacity>
  );

  if (isLoading) {
    return <HistorySkeleton />;
  }

  if (error) {
    return <ErrorHandler error={error} onRetry={() => mutate()} />;
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "bottom"]}
    >
      <Box flex={1} backgroundColor="background">
        <Box paddingHorizontal="m" paddingTop="l" paddingBottom="m">
          <Text variant="caption">Manage your past spotlight sessions</Text>
        </Box>

        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
          refreshControl={
            <RefreshControl
              refreshing={isValidating && conversations !== undefined}
              onRefresh={onRefresh}
              tintColor={theme.colors.primary}
              colors={[theme.colors.primary]}
            />
          }
          ListEmptyComponent={
            !isLoading ? (
              <Box paddingVertical="xxl" alignItems="center">
                <MaterialIcons name="history" size={48} color={theme.colors.muted} />
                <Text variant="body" color="mutedForeground" marginTop="m">
                  No conversations yet.
                </Text>
              </Box>
            ) : null
          }
        />
      </Box>
    </SafeAreaView>
  );
}
