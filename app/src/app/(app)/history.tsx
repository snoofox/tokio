import React, { useEffect, useState } from "react";
import { FlatList, TouchableOpacity, View } from "react-native";
import { Box, Text } from "@/components/ui/primitives";
import http from "@/utils/http";
import { router } from "expo-router";
import { useTheme } from "@shopify/restyle";
import { Theme } from "@/theme";

interface Conversation {
  id: number;
  title: string;
  createdAt: string;
}

export default function HistoryScreen() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const theme = useTheme<Theme>();

  useEffect(() => {
    const fetchConvs = async () => {
      try {
        const res = await http.get("/api/conversations");
        if (Array.isArray(res.data)) {
          setConversations(res.data);
        }
      } catch (e) {
        console.error(e);
      }
    };
    fetchConvs();
  }, []);

  return (
    <Box flex={1} backgroundColor="background" paddingTop="l">
      <Box paddingHorizontal="m" marginBottom="m">
        <Text variant="header">Chat History</Text>
      </Box>
      <FlatList
        data={conversations}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => router.push(`/spotlight?conversationId=${item.id}`)}
          >
            <Box
              padding="m"
              borderBottomWidth={1}
              borderColor="border"
              backgroundColor="card"
              flexDirection="row"
              justifyContent="space-between"
              alignItems="center"
            >
              <Box>
                <Text variant="body" fontWeight="bold">
                  {item.title || `Conversation #${item.id}`}
                </Text>
                <Text variant="caption" color="mutedForeground">
                  {new Date(item.createdAt).toLocaleString()}
                </Text>
              </Box>
            </Box>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <Box padding="xl" alignItems="center">
            <Text color="mutedForeground">No conversations yet.</Text>
          </Box>
        }
      />
    </Box>
  );
}
