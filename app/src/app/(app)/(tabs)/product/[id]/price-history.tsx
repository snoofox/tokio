import React, { useMemo, useState, useCallback } from "react";
import {
  ScrollView,
  useWindowDimensions,
  RefreshControl,
  Alert as RNAlert,
  TextInput,
  TouchableOpacity,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import Svg, { Path, Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { AxiosError } from "axios";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import http from "@/utils/http";
import { PriceHistory, PriceAlert } from "@/types/api";

import PriceHistorySkeleton from "@/components/skeletons/price-history-skeleton";
import { Button } from "@/components/ui/button";
import { Paywall } from "@/components/ui/paywall";
import { Dialog } from "@/components/ui/dialog";
import { DesktopContainer } from "@/components/desktop-container";
import { ScreenHeader } from "@/components/screen-header";
import { SafeAreaView } from "react-native-safe-area-context";

const CHART_HEIGHT = 220;
const CHART_PADDING = 40;

const formatDate = (dateStr: string) => {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

export default function PriceHistoryScreen() {
  const { id, title, currentPrice, currency } = useLocalSearchParams<{
    id: string;
    title: string;
    currentPrice: string;
    currency: string;
  }>();
  const theme = useTheme<Theme>();
  const { width } = useWindowDimensions();
  const [refreshing, setRefreshing] = useState(false);
  const queryClient = useQueryClient();

  const [isModalVisible, setIsModalVisible] = useState(false);
  const [targetPrice, setTargetPrice] = useState("");
  const [showPaywall, setShowPaywall] = useState(false);

  const {
    data: history,
    isLoading,
    refetch,
  } = useQuery<PriceHistory[]>({
    queryKey: [`/product/${id}/price-history`],
    queryFn: async () => {
      const res = await http.get(`/product/${id}/price-history`);
      return res.data;
    },
    enabled: !!id,
  });

  const { data: alertData } = useQuery<PriceAlert | null>({
    queryKey: [`/product/${id}/alert`],
    queryFn: async () => {
      const res = await http.get(`/product/${id}/alert`);
      return res.data.alert;
    },
    enabled: !!id,
  });

  const createAlert = useMutation({
    mutationFn: async (price: number) => {
      const res = await http.post(`/product/${id}/alert`, { target_price: price });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/product/${id}/alert`] });
      setIsModalVisible(false);
      RNAlert.alert("Success", "Price alert set successfully!");
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      if (error.response?.status === 403) {
        setShowPaywall(true);
      } else {
        RNAlert.alert("Error", error.response?.data?.message || "Failed to set price alert");
      }
    },
  });

  const deleteAlert = useMutation({
    mutationFn: async () => {
      if (!alertData?.ID) return;
      await http.delete(`/alerts/${alertData.ID}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/product/${id}/alert`] });
      RNAlert.alert("Success", "Price alert removed");
    },
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      refetch(),
      queryClient.invalidateQueries({ queryKey: [`/product/${id}/alert`] }),
    ]);
    setRefreshing(false);
  }, [refetch, queryClient, id]);

  const stats = useMemo(() => {
    if (!history?.length) {
      const currentValue = Number(currentPrice) || 0;
      return {
        lowest: currentValue,
        highest: currentValue,
        average: currentValue,
        current: currentValue,
      };
    }
    const prices = history.map((d) => d.Price);
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    const average = prices.reduce((a, b) => a + b, 0) / prices.length;
    const current = history[history.length - 1].Price;

    return { lowest, highest, average, current };
  }, [history, currentPrice]);

  const chartData = useMemo(() => {
    if (!history || history.length < 2) return null;

    const prices = history.map((d) => d.Price);
    const minPrice = Math.min(...prices) * 0.95;
    const maxPrice = Math.max(...prices) * 1.05;
    const range = maxPrice - minPrice || 1;

    const chartWidth = width - 40; // Horizontal padding
    const stepX = (chartWidth - CHART_PADDING * 2) / (history.length - 1);

    const points = history.map((d, i) => {
      const x = CHART_PADDING + i * stepX;
      const y =
        CHART_HEIGHT -
        CHART_PADDING -
        ((d.Price - minPrice) / range) * (CHART_HEIGHT - CHART_PADDING * 2);
      return { x, y, price: d.Price, date: d.SeenAt };
    });

    let path = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      path += ` L ${points[i].x} ${points[i].y}`;
    }

    const areaPath = `${path} L ${points[points.length - 1].x} ${CHART_HEIGHT} L ${points[0].x} ${CHART_HEIGHT} Z`;

    return { points, path, areaPath, minPrice, maxPrice };
  }, [history, width]);

  if (isLoading && !history) {
    return <PriceHistorySkeleton />;
  }

  const statItems: { label: string; val: number | string; color: keyof Theme["colors"] }[] = [
    { label: "Lowest", val: stats.lowest, color: "green" },
    { label: "Highest", val: stats.highest, color: "destructive" },
    { label: "Average", val: stats.average, color: "foreground" },
    {
      label: "Volatility",
      val:
        stats.lowest === stats.highest
          ? "0%"
          : `${((((stats.highest || 0) - (stats.lowest || 0)) / (stats.lowest || 1)) * 100).toFixed(1)}%`,
      color: "foreground",
    },
  ];

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      edges={["left", "right", "bottom"]}
    >
      <Box flex={1} backgroundColor="background">
        <DesktopContainer>
          <ScreenHeader showBackButton />
          <ScrollView
            contentContainerStyle={{ padding: 20 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={theme.colors.primary}
              />
            }
          >
            <Box marginBottom="xl">
              <Text
                variant="caption"
                color="primary"
                textTransform="uppercase"
                fontWeight="800"
                letterSpacing={1.5}
                fontSize={12}
                marginBottom="xs"
              >
                Price Analytics
              </Text>
              <Text variant="subheader" fontSize={24} marginBottom="xs">
                {title}
              </Text>
              <Box flexDirection="row" alignItems="center">
                <Text variant="header" color="foreground" fontSize={32}>
                  {`${currency} ${stats.current.toFixed(0)}`}
                </Text>
              </Box>
            </Box>

            <Box
              backgroundColor="card"
              padding="m"
              borderRadius="m"
              borderWidth={1}
              borderColor="muted"
              marginBottom="xl"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 4,
                elevation: 1,
              }}
            >
              <Box flexDirection="row" alignItems="center" justifyContent="space-between">
                <Box flexDirection="row" alignItems="center" flex={1}>
                  <Box
                    width={40}
                    height={40}
                    borderRadius="full"
                    backgroundColor={alertData ? "primary" : "secondary"}
                    justifyContent="center"
                    alignItems="center"
                    marginRight="m"
                  >
                    <MaterialIcons
                      name={alertData ? "notifications-active" : "notifications-none"}
                      size={22}
                      color={alertData ? theme.colors.primaryForeground : theme.colors.primary}
                    />
                  </Box>
                  <Box flex={1}>
                    <Text variant="subheader" fontSize={16}>
                      Price Alerts
                    </Text>
                    <Text variant="caption" color="mutedForeground" numberOfLines={1}>
                      {alertData
                        ? `Notifying at ${currency} ${alertData.TargetPrice.toFixed(0)}`
                        : "Tap to set target price"}
                    </Text>
                  </Box>
                </Box>

                <TouchableOpacity
                  onPress={() => {
                    if (alertData) {
                      setTargetPrice(alertData.TargetPrice.toFixed(0));
                    } else {
                      setTargetPrice((stats.current * 0.9).toFixed(0));
                    }
                    setIsModalVisible(true);
                  }}
                  activeOpacity={0.7}
                >
                  <Box
                    width={44}
                    height={44}
                    borderRadius="full"
                    backgroundColor="primary"
                    alignItems="center"
                    justifyContent="center"
                    style={{
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 1 },
                      shadowOpacity: 0.08,
                      shadowRadius: 8,
                      elevation: 2,
                    }}
                  >
                    <MaterialIcons
                      name={alertData ? "edit" : "add"}
                      size={24}
                      color={theme.colors.primaryForeground}
                    />
                  </Box>
                </TouchableOpacity>
              </Box>
            </Box>

            <Box marginBottom="xl">
              <Box
                backgroundColor="card"
                borderRadius="m"
                borderWidth={1}
                borderColor="muted"
                padding="none"
                style={{
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.05,
                  shadowRadius: 4,
                  elevation: 1,
                }}
              >
                <Box padding="m" borderBottomWidth={1} borderColor="muted">
                  <Text variant="caption" fontWeight="700" color="foreground">
                    PRICE TREND
                  </Text>
                </Box>
                <Box height={CHART_HEIGHT} width="100%" justifyContent="center" alignItems="center">
                  {chartData ? (
                    <Svg height={CHART_HEIGHT} width={width - 40}>
                      <Defs>
                        <LinearGradient id="gradient" x1="0" y1="0" x2="0" y2="1">
                          <Stop offset="0" stopColor={theme.colors.primary} stopOpacity="0.15" />
                          <Stop offset="1" stopColor={theme.colors.primary} stopOpacity="0" />
                        </LinearGradient>
                      </Defs>

                      {/* Area under line */}
                      <Path d={chartData.areaPath} fill="url(#gradient)" />

                      {/* Main Line */}
                      <Path
                        d={chartData.path}
                        stroke={theme.colors.primary}
                        strokeWidth="2.5"
                        fill="none"
                      />

                      {/* Points */}
                      {chartData.points.map((p, i) => (
                        <Circle
                          key={i}
                          cx={p.x}
                          cy={p.y}
                          r="4"
                          fill={theme.colors.card}
                          stroke={theme.colors.primary}
                          strokeWidth="2"
                        />
                      ))}

                      <Box position="absolute" left={CHART_PADDING} bottom={10}>
                        <Text
                          variant="caption"
                          color="mutedForeground"
                          fontSize={10}
                          fontWeight="700"
                        >
                          {history ? formatDate(history[0].SeenAt).toUpperCase() : ""}
                        </Text>
                      </Box>

                      <Box position="absolute" right={CHART_PADDING} bottom={10}>
                        <Text
                          variant="caption"
                          color="mutedForeground"
                          fontSize={10}
                          fontWeight="700"
                        >
                          {history
                            ? formatDate(history[history.length - 1].SeenAt).toUpperCase()
                            : ""}
                        </Text>
                      </Box>
                    </Svg>
                  ) : (
                    <Box alignItems="center" px="xl">
                      <MaterialIcons
                        name="insights"
                        size={40}
                        color={theme.colors.mutedForeground}
                      />
                      <Text variant="caption" mt="s" textAlign="center">
                        More data needed to show trend
                      </Text>
                    </Box>
                  )}
                </Box>
              </Box>
            </Box>

            <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="xl">
              {statItems.map((item) => (
                <Box
                  key={item.label}
                  flex={1}
                  minWidth="45%"
                  backgroundColor="card"
                  p="m"
                  borderRadius="m"
                  borderWidth={1}
                  borderColor="muted"
                >
                  <Text
                    variant="caption"
                    color="mutedForeground"
                    fontSize={11}
                    textTransform="uppercase"
                    fontWeight="700"
                    marginBottom="xs"
                  >
                    {item.label}
                  </Text>
                  <Text variant="body" fontWeight="800" color={item.color} fontSize={18}>
                    {typeof item.val === "number" ? `${currency} ${item.val.toFixed(0)}` : item.val}
                  </Text>
                </Box>
              ))}
            </Box>

            <Box
              backgroundColor="secondary"
              padding="l"
              borderRadius="m"
              borderWidth={1}
              borderColor="muted"
              marginBottom="xl"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 4,
                elevation: 1,
              }}
            >
              <Box flexDirection="row" alignItems="center" marginBottom="s">
                <MaterialIcons name="lightbulb" size={20} color="black" />
                <Text
                  variant="body"
                  fontWeight="800"
                  marginLeft="s"
                  color="black"
                  textTransform="uppercase"
                  fontSize={14}
                  letterSpacing={0.5}
                >
                  Tokio Insight
                </Text>
              </Box>
              <Text variant="body" color="black" fontSize={15} lineHeight={22}>
                {history && history.length < 2
                  ? "We've just started tracking this product. Check back soon for price drop insights!"
                  : stats.current <= stats.lowest * 1.05
                    ? "The price is near its all-time low. This is the optimal time to buy."
                    : "Prices have been lower previously. We recommend waiting for a drop or setting an alert."}
              </Text>
            </Box>
          </ScrollView>
        </DesktopContainer>

        {/* Price Alert Dialog */}
        <Dialog
          visible={isModalVisible}
          onClose={() => setIsModalVisible(false)}
          title="Set Price Alert"
        >
          <Text variant="body" color="mutedForeground" marginBottom="l">
            We&apos;ll notify you when the price drops below your target price.
          </Text>

          <Box
            flexDirection="row"
            alignItems="center"
            borderWidth={1}
            borderColor="muted"
            borderRadius="m"
            paddingHorizontal="m"
            marginBottom="xl"
            height={56}
          >
            <Text variant="subheader" marginRight="s">
              {currency}
            </Text>
            <TextInput
              style={{
                flex: 1,
                fontSize: 20,
                fontWeight: "800",
                color: theme.colors.foreground,
              }}
              keyboardType="numeric"
              value={targetPrice}
              onChangeText={setTargetPrice}
              placeholder="Target price"
              placeholderTextColor={theme.colors.mutedForeground}
              autoFocus
            />
          </Box>

          <Box gap="s">
            <Button
              label={alertData ? "Update Alert" : "Set Alert"}
              onPress={() => createAlert.mutate(Number(targetPrice))}
              isLoading={createAlert.isPending}
              block
            />
            {alertData && (
              <Button
                variant="ghost"
                label="Stop Tracking"
                onPress={() => {
                  RNAlert.alert("Remove Alert", "Are you sure?", [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Remove",
                      style: "destructive",
                      onPress: () => {
                        deleteAlert.mutate();
                        setIsModalVisible(false);
                      },
                    },
                  ]);
                }}
                block
              />
            )}

            <Button variant="ghost" label="Cancel" onPress={() => setIsModalVisible(false)} block />
          </Box>
        </Dialog>

        <Paywall
          isVisible={showPaywall}
          onClose={() => setShowPaywall(false)}
          title="Price Alert Limit Reached"
          description="Free users can set limited price alerts. Upgrade to Tokio Pro for unlimited alerts."
        />
      </Box>
    </SafeAreaView>
  );
}
