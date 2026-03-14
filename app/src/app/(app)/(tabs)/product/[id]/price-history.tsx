import React, { useMemo, useState, useCallback } from "react";
import { ScrollView, useWindowDimensions, RefreshControl } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import Svg, { Path, Circle, Defs, LinearGradient, Stop } from "react-native-svg";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import http from "@/utils/http";
import { PriceHistory } from "@/types/api";
import { ShadowBox } from "@/components/ui/shadow-box";
import PriceHistorySkeleton from "@/components/skeletons/price-history-skeleton";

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

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const displayData = useMemo(() => history || [], [history]);

  const chartData = useMemo(() => {
    if (displayData.length < 2) return null;

    const prices = displayData.map((d) => d.Price);
    const minPrice = Math.min(...prices) * 0.95;
    const maxPrice = Math.max(...prices) * 1.05;
    const range = maxPrice - minPrice || 1;

    const chartWidth = width - 40; // Horizontal padding
    const stepX = (chartWidth - CHART_PADDING * 2) / (displayData.length - 1);

    const points = displayData.map((d, i) => {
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
  }, [displayData, width]);

  const stats = useMemo(() => {
    if (!displayData.length) {
      const currentValue = Number(currentPrice) || 0;
      return {
        lowest: currentValue,
        highest: currentValue,
        average: currentValue,
        current: currentValue,
      };
    }
    const prices = displayData.map((d) => d.Price);
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    const average = prices.reduce((a, b) => a + b, 0) / prices.length;
    const current = displayData[displayData.length - 1].Price;

    return { lowest, highest, average, current };
  }, [displayData, currentPrice]);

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
    <Box flex={1} backgroundColor="background">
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
            <Text variant="header" color="foreground" fontSize={28}>
              {currency}
              {stats.current.toFixed(0)}
            </Text>
          </Box>
        </Box>

        <Box marginBottom="xl">
          <ShadowBox
            backgroundColor="card"
            borderRadius="m"
            borderWidth={1.5}
            borderColor="border"
            padding="none"
            offset={3}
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
                    <Text variant="caption" color="mutedForeground" fontSize={10} fontWeight="700">
                      {formatDate(displayData[0].SeenAt).toUpperCase()}
                    </Text>
                  </Box>

                  <Box position="absolute" right={CHART_PADDING} bottom={10}>
                    <Text variant="caption" color="mutedForeground" fontSize={10} fontWeight="700">
                      {formatDate(displayData[displayData.length - 1].SeenAt).toUpperCase()}
                    </Text>
                  </Box>
                </Svg>
              ) : (
                <Box alignItems="center" px="xl">
                  <MaterialIcons name="insights" size={40} color={theme.colors.mutedForeground} />
                  <Text variant="caption" mt="s" textAlign="center">
                    More data needed to show trend
                  </Text>
                </Box>
              )}
            </Box>
          </ShadowBox>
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
                {typeof item.val === "number" ? `${currency}${item.val.toFixed(0)}` : item.val}
              </Text>
            </Box>
          ))}
        </Box>

        <ShadowBox
          backgroundColor="secondary"
          padding="l"
          borderRadius="m"
          borderWidth={1.5}
          borderColor="border"
          offset={3}
          marginBottom="xl"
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
            {displayData.length < 2
              ? "We've just started tracking this product. Check back soon for price drop insights!"
              : stats.current <= stats.lowest * 1.05
                ? "The price is near its all-time low. This is the optimal time to buy."
                : "Prices have been lower previously. We recommend waiting for a drop or setting an alert."}
          </Text>
        </ShadowBox>
      </ScrollView>
    </Box>
  );
}
