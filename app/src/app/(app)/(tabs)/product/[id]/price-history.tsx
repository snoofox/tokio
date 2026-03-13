import React, { useMemo } from "react";
import { ScrollView, TouchableOpacity, useWindowDimensions } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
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

  const { data: history, isLoading } = useQuery<PriceHistory[]>({
    queryKey: [`/product/${id}/price-history`],
    queryFn: async () => {
      const res = await http.get(`/product/${id}/price-history`);
      return res.data;
    },
    enabled: !!id,
  });

  const mockHistory: PriceHistory[] = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 7 }).map((_, i) => ({
      ID: i,
      ProductID: id || "1",
      Price: Number(currentPrice || 1000) * (0.8 + Math.random() * 0.4),
      Available: true,
      SeenAt: new Date(now.getTime() - (6 - i) * 24 * 60 * 60 * 1000).toISOString(),
    }));
  }, [id, currentPrice]);

  const displayData = history && history.length > 1 ? history : mockHistory;

  const chartData = useMemo(() => {
    if (!displayData.length) return null;

    const prices = displayData.map((d) => d.Price);
    const minPrice = Math.min(...prices) * 0.95;
    const maxPrice = Math.max(...prices) * 1.05;
    const range = maxPrice - minPrice;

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
    if (!displayData.length) return null;
    const prices = displayData.map((d) => d.Price);
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    const average = prices.reduce((a, b) => a + b, 0) / prices.length;
    const current = displayData[displayData.length - 1].Price;

    return { lowest, highest, average, current };
  }, [displayData]);

  if (isLoading && !history) {
    return <PriceHistorySkeleton />;
  }

  return (
    <Box flex={1} backgroundColor="background">
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Box marginBottom="l">
          <Text
            variant="caption"
            color="mutedForeground"
            textTransform="uppercase"
            fontWeight="700"
          >
            Price Insights
          </Text>
          <Text variant="header" fontSize={24} marginBottom="xs">
            {title}
          </Text>
          <Box flexDirection="row" alignItems="center">
            <Text variant="subheader" color="primary">
              {currency} {stats?.current.toFixed(2)}
            </Text>
            {history && history.length === 0 && (
              <Box backgroundColor="accent" px="s" py="xs" borderRadius="s" marginLeft="s">
                <Text variant="caption" color="primary" fontWeight="700">
                  Mock Data
                </Text>
              </Box>
            )}
          </Box>
        </Box>

        <Box marginBottom="l">
          <ShadowBox padding="none" backgroundColor="card" borderWidth={0}>
            <Box height={CHART_HEIGHT} width="100%">
              {chartData && (
                <Svg height={CHART_HEIGHT} width={width - 40}>
                  <Defs>
                    <LinearGradient id="gradient" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor={theme.colors.primary} stopOpacity="0.3" />
                      <Stop offset="1" stopColor={theme.colors.primary} stopOpacity="0" />
                    </LinearGradient>
                  </Defs>

                  {/* Grid Lines (Simple) */}
                  <Path
                    d={`M ${CHART_PADDING} ${CHART_HEIGHT - CHART_PADDING} L ${
                      width - 40 - CHART_PADDING
                    } ${CHART_HEIGHT - CHART_PADDING}`}
                    stroke={theme.colors.border}
                    strokeWidth="1"
                  />

                  {/* Area under line */}
                  <Path d={chartData.areaPath} fill="url(#gradient)" />

                  {/* Main Line */}
                  <Path
                    d={chartData.path}
                    stroke={theme.colors.primary}
                    strokeWidth="3"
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
                    <Text variant="caption" color="mutedForeground">
                      {formatDate(displayData[0].SeenAt)}
                    </Text>
                  </Box>

                  <Box position="absolute" right={CHART_PADDING} bottom={10}>
                    <Text variant="caption" color="mutedForeground">
                      {formatDate(displayData[displayData.length - 1].SeenAt)}
                    </Text>
                  </Box>
                </Svg>
              )}
            </Box>
          </ShadowBox>
        </Box>

        <Box flexDirection="row" flexWrap="wrap" gap="m" marginBottom="l">
          <Box flex={1} minWidth="45%" backgroundColor="card" p="m" borderRadius="m">
            <Text variant="caption" color="mutedForeground">
              Lowest Price
            </Text>
            <Text variant="body" fontWeight="700" color="green">
              {currency} {stats?.lowest.toFixed(2)}
            </Text>
          </Box>
          <Box flex={1} minWidth="45%" backgroundColor="card" p="m" borderRadius="m">
            <Text variant="caption" color="mutedForeground">
              Highest Price
            </Text>
            <Text variant="body" fontWeight="700" color="destructive">
              {currency} {stats?.highest.toFixed(2)}
            </Text>
          </Box>
          <Box flex={1} minWidth="45%" backgroundColor="card" p="m" borderRadius="m">
            <Text variant="caption" color="mutedForeground">
              Average Price
            </Text>
            <Text variant="body" fontWeight="700">
              {currency} {stats?.average.toFixed(2)}
            </Text>
          </Box>
          <Box flex={1} minWidth="45%" backgroundColor="card" p="m" borderRadius="m">
            <Text variant="caption" color="mutedForeground">
              Price Volatility
            </Text>
            <Text variant="body" fontWeight="700">
              {(
                (((stats?.highest || 0) - (stats?.lowest || 0)) / (stats?.lowest || 1)) *
                100
              ).toFixed(1)}
              %
            </Text>
          </Box>
        </Box>

        <Box backgroundColor="secondary" p="l" borderRadius="l" marginBottom="xl">
          <Box flexDirection="row" alignItems="center" marginBottom="s">
            <MaterialIcons name="lightbulb" size={20} color="black" />
            <Text variant="body" fontWeight="700" marginLeft="s" color="black">
              Tokio Insight
            </Text>
          </Box>
          <Text variant="body" color="black" opacity={0.8}>
            {stats && stats.current <= stats.lowest * 1.05
              ? "This is a great time to buy! The price is currently near its all-time low."
              : "The price has been lower in the past. You might want to wait for a drop or set an alert."}
          </Text>
        </Box>
      </ScrollView>
    </Box>
  );
}
