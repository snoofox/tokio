import React from "react";
import { FlatList, TouchableOpacity, RefreshControl, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { Box, Text } from "@/components/ui/primitives";
import { AGENT_URL } from "@/utils/cfg";
import { Link } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Shimmer } from "@/components/ui/shimmer";
import { DesktopContainer } from "@/components/ui/container";
import { ScreenHeader } from "@/components/ui/header";
import { AnyError } from "@/types/api";
import { toast } from "@/libs/toast";
import Await from "@/components/ui/await";
import http from "@/libs/http";

interface Thread {
  id: string;
  title: string;
  createdAt: string;
}

export default function HistoryScreen() {
  const theme = useTheme<Theme>();
  const qc = useQueryClient();

  const query = useQuery<Thread[], AnyError>({
    queryKey: [`${AGENT_URL}/api/chat/threads`],
  });

  const { mutate } = useMutation({
    mutationFn: (id: string) => http.delete(`${AGENT_URL}/api/chat/threads/${id}`),
    onMutate: async (id) => {
      const prev = qc.getQueryData<Thread[]>([`${AGENT_URL}/api/chat/threads`]);
      qc.setQueryData<Thread[]>([`${AGENT_URL}/api/chat/threads`], (old) =>
        old?.filter((c) => c.id !== id),
      );
      return { prev };
    },
    onError: (_err, _id, ctx) => {
      qc.setQueryData([`${AGENT_URL}/api/chat/threads`], ctx?.prev);
      toast.error("Failed to delete conversation.");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: [`${AGENT_URL}/api/chat/threads`] });
    },
  });

  const renderItem = ({ item }: { item: Thread }) => (
    <Box position="relative" marginHorizontal="l" marginVertical="xs">
      <Link href={`/spotlight?threadId=${item.id}`} asChild>
        <TouchableOpacity activeOpacity={0.7}>
          <Box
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
                {item.title || `Untitled conversation`}
              </Text>
              <Text
                variant="caption"
                color="mutedForeground"
                fontSize={11}
                style={{ marginTop: 2 }}
              >
                {(() => {
                  const dateStr = item.createdAt.endsWith("Z")
                    ? item.createdAt
                    : item.createdAt + "Z";
                  const date = new Date(dateStr);
                  return (
                    <>
                      {date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                      {" • "}
                      {date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                    </>
                  );
                })()}
              </Text>
            </Box>

            <Box flexDirection="row" alignItems="center" gap="s">
              {/* Spacer so text doesn't overlap absolute button */}
              <Box width={18} />
              <MaterialIcons name="chevron-right" size={20} color={theme.colors.mutedForeground} />
            </Box>
          </Box>
        </TouchableOpacity>
      </Link>

      {/* Delete button positioned absolutely outside the Link so clicks don't bubble to <a> */}
      <TouchableOpacity
        onPress={() => mutate(item.id)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        style={{
          position: "absolute",
          right: 36,
          top: 0,
          bottom: 0,
          justifyContent: "center",
          paddingHorizontal: 12,
        }}
      >
        <MaterialIcons name="close" size={18} color={theme.colors.mutedForeground} opacity={0.5} />
      </TouchableOpacity>
    </Box>
  );

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "bottom"]}
    >
      <DesktopContainer>
        <Await state={query} fallback={<Skeleton />}>
          {(conversations) => (
            <>
              <ScreenHeader title="Chat History" showBackButton />
              <Box flex={1} backgroundColor="background">
                <FlatList
                  data={conversations}
                  keyExtractor={(item) => item.id}
                  renderItem={renderItem}
                  contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
                  refreshControl={
                    <RefreshControl
                      refreshing={query.isRefetching}
                      onRefresh={query.refetch}
                      tintColor={theme.colors.primary}
                      colors={[theme.colors.primary]}
                    />
                  }
                  ListEmptyComponent={
                    !query.isPending ? (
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
                          <MaterialIcons
                            name="history"
                            size={28}
                            color={theme.colors.mutedForeground}
                          />
                        </Box>
                        <Text variant="bodyBold" color="mutedForeground">
                          No chats yet
                        </Text>
                      </Box>
                    ) : null
                  }
                />
              </Box>
            </>
          )}
        </Await>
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
