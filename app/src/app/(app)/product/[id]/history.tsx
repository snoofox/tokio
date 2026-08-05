import React, { useMemo, useState } from "react";
import { useDisclosure } from "@/hooks/use-disclosure";
import {
  ScrollView,
  RefreshControl,
  TextInput,
  TouchableOpacity,
  View,
  StyleSheet,
} from "react-native";
import { useLayout } from "@/hooks/use-layout";
import { useLocalSearchParams } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MaterialIcons } from "@expo/vector-icons";
import { useTheme } from "@shopify/restyle";
import Svg, {
  Path,
  Circle,
  Defs,
  LinearGradient,
  Stop,
  Line,
  Text as SvgText,
} from "react-native-svg";
import { AxiosError } from "axios";

import { Box, Text } from "@/components/ui/primitives";
import { Theme } from "@/theme";
import { PriceHistory, PriceAlert, AnyError } from "@/types/api";

import { Shimmer } from "@/components/ui/shimmer";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DesktopContainer } from "@/components/ui/container";
import { ScreenHeader } from "@/components/ui/header";
import { SafeAreaView } from "react-native-safe-area-context";
import { toast } from "@/libs/toast";
import Await from "@/components/ui/await";
import http from "@/libs/http";

const CHART_HEIGHT = 200;
const CHART_PAD_X = 16;
const CHART_PAD_Y = 24;

const fmtDate = (s: string) =>
  new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const fmtPrice = (currency: string, n: number) => `${currency} ${n.toFixed(0)}`;

export default function PriceHistoryScreen() {
  const { id, title, currentPrice, currency } = useLocalSearchParams<{
    id: string;
    title: string;
    currentPrice: string;
    currency: string;
  }>();
  const theme = useTheme<Theme>();
  const { width } = useLayout();
  const alertDialog = useDisclosure();
  const [targetPrice, setTargetPrice] = useState("");
  const qc = useQueryClient();
  const c = theme.colors;

  const query = useQuery<PriceHistory[], AnyError>({
    queryKey: [`/product/${id}/price-history`],
  });

  const {
    data: alertsResponse,
    isError: isAlertsError,
    refetch: refetchAlerts,
    isRefetching: isRefetchingAlerts,
  } = useQuery<{ alert: PriceAlert | null } | null>({
    queryKey: [`/product/${id}/alert`],
    enabled: !!id,
  });

  const alerts = alertsResponse?.alert || null;

  const createAlert = useMutation({
    mutationFn: async (price: number) =>
      (await http.post(`/product/${id}/alert`, { target_price: price })).data,
    onMutate: async (price) => {
      const prev = qc.getQueryData([`/product/${id}/alert`]);
      qc.setQueryData([`/product/${id}/alert`], { alert: { TargetPrice: price, IsActive: true } });
      return { prev };
    },
    onError: (err: AxiosError<{ message?: string }>, _, ctx) => {
      if (ctx?.prev) qc.setQueryData([`/product/${id}/alert`], ctx.prev);
      if (err.response?.status === 402) return;
      const axiosErr = err as AxiosError<{ error: string }>;
      toast.error(axiosErr.response?.data?.error || "Something went wrong.");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: [`/product/${id}/alert`] });
      alertDialog.close();
    },
  });

  const deleteAlert = useMutation({
    mutationFn: async () => {
      if (!alerts?.ID) return;
      await http.delete(`/alerts/${alerts.ID}`);
    },
    onMutate: async () => {
      const prev = qc.getQueryData([`/product/${id}/alert`]);
      qc.setQueryData([`/product/${id}/alert`], { alert: null });
      return { prev };
    },
    onError: (err, _, ctx) => {
      if (ctx?.prev) qc.setQueryData([`/product/${id}/alert`], ctx.prev);
      const axiosErr = err as AxiosError<{ error: string }>;
      const msg = axiosErr.response?.data?.error || "Something went wrong.";
      toast.error(msg);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: [`/product/${id}/alert`] });
      qc.invalidateQueries({ queryKey: ["/alerts"] });
    },
  });

  const stats = useMemo(() => {
    if (!query.data?.length) {
      const v = Number(currentPrice) || 0;
      return { lowest: v, highest: v, average: v, current: v };
    }
    const prices = query.data.map((d) => d.Price);
    return {
      lowest: Math.min(...prices),
      highest: Math.max(...prices),
      average: prices.reduce((a, b) => a + b, 0) / prices.length,
      current: query.data[query.data.length - 1].Price,
    };
  }, [query.data, currentPrice]);

  const chart = useMemo(() => {
    if (!query.data || query.data.length < 2) return null;

    const prices = query.data.map((d) => d.Price);
    const minPrice = Math.min(...prices) * 0.95;
    const maxPrice = Math.max(...prices) * 1.05;
    const range = maxPrice - minPrice || 1;
    const chartW = width - 48;
    const innerW = chartW - CHART_PAD_X * 2;
    const innerH = CHART_HEIGHT - CHART_PAD_Y * 2;
    const stepX = innerW / (query.data.length - 1);

    const points = query.data.map((d, i) => ({
      x: CHART_PAD_X + i * stepX,
      y: CHART_PAD_Y + innerH - ((d.Price - minPrice) / range) * innerH,
      price: d.Price,
      date: d.SeenAt,
    }));

    let path = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const cpX = (prev.x + curr.x) / 2;
      path += ` C ${cpX} ${prev.y} ${cpX} ${curr.y} ${curr.x} ${curr.y}`;
    }

    const areaPath = `${path} L ${points[points.length - 1].x} ${CHART_HEIGHT} L ${points[0].x} ${CHART_HEIGHT} Z`;

    const guides = [0, 0.5, 1].map((t) => ({
      y: CHART_PAD_Y + innerH * (1 - t),
      price: minPrice + range * t,
    }));

    return { points, path, areaPath, guides, chartW };
  }, [query.data, width]);

  const isNearLow = stats.highest > stats.lowest && stats.current <= stats.lowest * 1.05;
  const volatility =
    stats.lowest === stats.highest
      ? "0%"
      : `${(((stats.highest - stats.lowest) / stats.highest) * 100).toFixed(1)}%`;

  const statItems = [
    { label: "Lowest", val: fmtPrice(currency, stats.lowest), highlight: true },
    { label: "Highest", val: fmtPrice(currency, stats.highest), highlight: false },
    { label: "Average", val: fmtPrice(currency, stats.average), highlight: false },
    { label: "Price Swing", val: volatility, highlight: false },
  ];

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: c.background }}
      edges={["left", "right", "bottom"]}
    >
      <Box flex={1} backgroundColor="background">
        <DesktopContainer>
          <Await state={query} fallback={<Skeleton />} showBack>
            <>
              <ScreenHeader showBackButton />
              <ScrollView
                contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
                refreshControl={
                  <RefreshControl
                    refreshing={query.isRefetching}
                    onRefresh={async () =>
                      await Promise.all([
                        query.refetch(),
                        qc.invalidateQueries({ queryKey: [`/product/${id}/alert`] }),
                      ])
                    }
                    tintColor={c.primary}
                  />
                }
              >
                {/* ── Hero block ── */}
                <Box marginBottom="xl" paddingTop="m">
                  <Text
                    variant="captionBold"
                    color="primary"
                    textTransform="uppercase"
                    letterSpacing={2}
                    fontSize={11}
                    marginBottom="xs"
                  >
                    Price History
                  </Text>
                  <Text
                    variant="subheader"
                    fontSize={22}
                    lineHeight={28}
                    marginBottom="s"
                    numberOfLines={2}
                  >
                    {title}
                  </Text>
                  <Box flexDirection="row" alignItems="flex-end" gap="s">
                    <Text variant="header" color="primary" fontSize={36} lineHeight={40}>
                      {fmtPrice(currency, stats.current)}
                    </Text>
                    {isNearLow && (
                      <Box
                        backgroundColor="secondary"
                        px="s"
                        py="xs"
                        borderRadius="s"
                        style={{ marginBottom: 4 }}
                      >
                        <Text
                          variant="captionExtraBold"
                          fontSize={10}
                          letterSpacing={0.5}
                          color="secondaryForeground"
                        >
                          ALL-TIME LOW
                        </Text>
                      </Box>
                    )}
                  </Box>
                </Box>

                {/* ── Alert card ── */}
                {isAlertsError && (
                  <Box
                    backgroundColor="accent"
                    borderRadius="m"
                    padding="m"
                    marginBottom="m"
                    flexDirection="row"
                    alignItems="center"
                    gap="s"
                    style={{ borderWidth: 1, borderColor: theme.colors.destructive + "30" }}
                  >
                    <MaterialIcons
                      name="error-outline"
                      size={20}
                      color={theme.colors.destructive}
                    />
                    <Text variant="body" fontSize={14} flex={1}>
                      Couldn&apos;t load your price trackers.
                    </Text>
                    <Button
                      label="Retry"
                      variant="outline"
                      onPress={() => refetchAlerts()}
                      isLoading={isRefetchingAlerts}
                      style={{ paddingVertical: 4, paddingHorizontal: 12, borderRadius: 4 }}
                    />
                  </Box>
                )}

                <Box
                  backgroundColor="card"
                  borderRadius="m"
                  borderWidth={1}
                  borderColor="muted"
                  padding="m"
                  flexDirection="row"
                  alignItems="center"
                  marginBottom="xl"
                >
                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={{ flex: 1, flexDirection: "row", alignItems: "center" }}
                    onPress={() => {
                      setTargetPrice(
                        alerts ? alerts.TargetPrice.toFixed(0) : (stats.current * 0.9).toFixed(0),
                      );
                      alertDialog.open();
                    }}
                  >
                    <View
                      style={[
                        styles.alertIcon,
                        { backgroundColor: alerts ? c.secondary : c.accent, marginRight: 16 },
                      ]}
                    >
                      <MaterialIcons
                        name={alerts ? "notifications-active" : "notifications-none"}
                        size={20}
                        color={alerts ? "black" : c.primary}
                      />
                    </View>
                    <Box flex={1}>
                      <Text variant="bodySemiBold" fontSize={14}>
                        {alerts ? "Price Tracker Active" : "Track This Price"}
                      </Text>
                      <Text variant="caption" color="mutedForeground" fontSize={12}>
                        {alerts
                          ? `Notifying at ${fmtPrice(currency, alerts.TargetPrice)}`
                          : "Get notified when the price drops"}
                      </Text>
                    </Box>
                  </TouchableOpacity>

                  {alerts ? (
                    <Box flexDirection="row" alignItems="center" gap="s">
                      <TouchableOpacity
                        onPress={() => {
                          setTargetPrice(alerts.TargetPrice.toFixed(0));
                          alertDialog.open();
                        }}
                        style={{ padding: 4 }}
                      >
                        <MaterialIcons name="edit" size={20} color={c.mutedForeground} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => deleteAlert.mutate()} style={{ padding: 4 }}>
                        <MaterialIcons name="delete-outline" size={22} color={c.primary} />
                      </TouchableOpacity>
                    </Box>
                  ) : (
                    <TouchableOpacity
                      onPress={() => {
                        setTargetPrice((stats.current * 0.9).toFixed(0));
                        alertDialog.open();
                      }}
                    >
                      <MaterialIcons name="chevron-right" size={20} color={c.mutedForeground} />
                    </TouchableOpacity>
                  )}
                </Box>

                {/* ── Insight ── */}
                <Box
                  marginBottom="xl"
                  padding="m"
                  borderRadius="m"
                  borderWidth={1}
                  borderColor="muted"
                  backgroundColor="card"
                >
                  <Box flexDirection="row" alignItems="center" gap="s" marginBottom="s">
                    <Box
                      width={32}
                      height={32}
                      borderRadius="full"
                      backgroundColor="secondary"
                      alignItems="center"
                      justifyContent="center"
                    >
                      <MaterialIcons
                        name="lightbulb"
                        size={16}
                        color={theme.colors.secondaryForeground}
                      />
                    </Box>
                    <Text
                      variant="bodyBold"
                      fontSize={13}
                      textTransform="uppercase"
                      letterSpacing={0.5}
                      color="secondary"
                    >
                      Tokio Says
                    </Text>
                  </Box>
                  <Text variant="body" fontSize={14} lineHeight={22} color="mutedForeground">
                    {!query.data || query.data.length < 2
                      ? "We've just started tracking this product. Check back soon for price drop insights."
                      : stats.highest === stats.lowest
                        ? "The price has remained steady since we started tracking it. Consider setting a tracker for price drops."
                        : isNearLow
                          ? "The price is near its all-time low. This is the optimal time to buy."
                          : "Prices have been lower previously. Consider setting a tracker for your target price."}
                  </Text>
                </Box>

                {/* ── Chart ── */}
                <Box marginBottom="xl">
                  <Box
                    backgroundColor="card"
                    borderRadius="m"
                    borderWidth={1}
                    borderColor="muted"
                    overflow="hidden"
                  >
                    <Box
                      paddingHorizontal="m"
                      paddingTop="m"
                      paddingBottom="s"
                      flexDirection="row"
                      alignItems="center"
                      justifyContent="space-between"
                    >
                      <Text
                        variant="captionBold"
                        fontSize={11}
                        letterSpacing={1.5}
                        textTransform="uppercase"
                        color="mutedForeground"
                      >
                        Price Trend
                      </Text>
                      {query.data && query.data.length >= 2 && (
                        <Text variant="caption" fontSize={11} color="mutedForeground">
                          {fmtDate(query.data[0].SeenAt)} —{" "}
                          {fmtDate(query.data[query.data.length - 1].SeenAt)}
                        </Text>
                      )}
                    </Box>

                    {chart ? (
                      <Svg height={CHART_HEIGHT} width={chart.chartW}>
                        <Defs>
                          <LinearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                            <Stop offset="0" stopColor={c.primary} stopOpacity="0.12" />
                            <Stop offset="1" stopColor={c.primary} stopOpacity="0" />
                          </LinearGradient>
                        </Defs>

                        {chart.guides.map((g, i) => (
                          <React.Fragment key={i}>
                            <Line
                              x1={CHART_PAD_X}
                              y1={g.y}
                              x2={chart.chartW - CHART_PAD_X}
                              y2={g.y}
                              stroke={c.border}
                              strokeWidth="1"
                              strokeDasharray="4,4"
                            />
                            <SvgText
                              x={CHART_PAD_X}
                              y={g.y - 4}
                              fill={c.mutedForeground}
                              fontSize="9"
                              fontFamily="Poppins_500Medium"
                            >
                              {fmtPrice(currency, g.price)}
                            </SvgText>
                          </React.Fragment>
                        ))}

                        <Path d={chart.areaPath} fill="url(#grad)" />
                        <Path d={chart.path} stroke={c.primary} strokeWidth="2" fill="none" />

                        {chart.points.map((p, i) => {
                          const isEdge = i === 0 || i === chart.points.length - 1;
                          const isExtreme = p.price === stats.lowest || p.price === stats.highest;
                          if (!isEdge && !isExtreme) return null;
                          return (
                            <Circle
                              key={i}
                              cx={p.x}
                              cy={p.y}
                              r={isExtreme ? 5 : 3}
                              fill={isExtreme ? c.primary : c.card}
                              stroke={c.primary}
                              strokeWidth="2"
                            />
                          );
                        })}
                      </Svg>
                    ) : (
                      <Box
                        height={CHART_HEIGHT}
                        alignItems="center"
                        justifyContent="center"
                        gap="s"
                      >
                        <MaterialIcons name="insights" size={36} color={c.border} />
                        <Text variant="caption" color="mutedForeground" textAlign="center">
                          More data needed to show trend
                        </Text>
                      </Box>
                    )}
                  </Box>
                </Box>

                {/* ── Stats grid ── */}
                <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="xl">
                  {statItems.map((item) => (
                    <Box
                      key={item.label}
                      flex={1}
                      minWidth="45%"
                      backgroundColor="card"
                      padding="m"
                      borderRadius="m"
                      borderWidth={1}
                      borderColor="muted"
                    >
                      <Text
                        variant="captionBold"
                        color="mutedForeground"
                        fontSize={10}
                        textTransform="uppercase"
                        letterSpacing={1}
                        marginBottom="xs"
                      >
                        {item.label}
                      </Text>
                      <Text
                        variant="bodyExtraBold"
                        fontSize={17}
                        color={item.highlight ? "primary" : "foreground"}
                      >
                        {item.val}
                      </Text>
                    </Box>
                  ))}
                </Box>
              </ScrollView>

              {/* ── Set/edit alert dialog ── */}
              <Dialog
                visible={alertDialog.isOpen}
                onClose={alertDialog.close}
                title="Track This Price"
              >
                <Text variant="body" color="mutedForeground" marginBottom="l" fontSize={14}>
                  We&apos;ll notify you when the price drops below your target.
                </Text>

                <Box
                  flexDirection="row"
                  alignItems="center"
                  borderWidth={1}
                  borderColor="border"
                  borderRadius="m"
                  paddingHorizontal="m"
                  marginBottom="xl"
                  height={52}
                  backgroundColor="card"
                >
                  <Text variant="bodySemiBold" marginRight="s" color="mutedForeground">
                    {currency}
                  </Text>
                  <TextInput
                    style={{
                      flex: 1,
                      fontSize: 20,
                      fontFamily: "Poppins_700Bold",
                      color: c.foreground,
                    }}
                    keyboardType="numeric"
                    value={targetPrice}
                    onChangeText={setTargetPrice}
                    placeholder="Target price"
                    placeholderTextColor={c.mutedForeground}
                    autoFocus
                  />
                </Box>
                {!alerts?.IsActive && (
                  <Box
                    flexDirection="row"
                    alignItems="center"
                    gap="s"
                    marginBottom="l"
                    paddingHorizontal="xs"
                  >
                    <MaterialIcons name="lock-outline" size={16} color={c.primary} />
                    <Text variant="caption" color="mutedForeground" flex={1}>
                      Requires a credit deposit. You only pay if the price actually drops! Cancel
                      anytime to get a full refund.
                    </Text>
                  </Box>
                )}

                <Box gap="s">
                  <Button
                    label={alerts ? "Update Tracker" : "Start Tracking"}
                    onPress={() => {
                      const price = parseFloat(targetPrice);
                      if (!isNaN(price) && price > 0) {
                        createAlert.mutate(price);
                      }
                    }}
                    isLoading={createAlert.isPending}
                    disabled={
                      isNaN(parseFloat(targetPrice)) ||
                      parseFloat(targetPrice) <= 0 ||
                      createAlert.isPending
                    }
                    block
                  />
                  <Button variant="ghost" label="Cancel" onPress={alertDialog.close} block />
                </Box>
              </Dialog>
            </>
          </Await>
        </DesktopContainer>
      </Box>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  alertIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
});

function Skeleton() {
  return (
    <Box flex={1} backgroundColor="background">
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero block Skeleton */}
        <Box marginBottom="xl" paddingTop="m">
          <Shimmer height={12} width={80} style={{ marginBottom: 8 }} />
          <Shimmer height={28} width="80%" style={{ marginBottom: 12 }} />
          <Box flexDirection="row" alignItems="center">
            <Shimmer height={40} width={120} />
          </Box>
        </Box>

        {/* Alert card Skeleton */}
        <Box
          backgroundColor="card"
          borderRadius="m"
          borderWidth={1}
          borderColor="muted"
          padding="m"
          flexDirection="row"
          alignItems="center"
          marginBottom="xl"
          height={68}
        >
          <Shimmer height={40} width={40} borderRadius={20} style={{ marginRight: 16 }} />
          <Box flex={1}>
            <Shimmer height={16} width={140} style={{ marginBottom: 6 }} />
            <Shimmer height={12} width={200} />
          </Box>
          <Shimmer height={20} width={20} borderRadius={10} />
        </Box>

        {/* Insight Skeleton */}
        <Box
          marginBottom="xl"
          padding="m"
          borderRadius="m"
          borderWidth={1}
          borderColor="muted"
          backgroundColor="card"
        >
          <Box flexDirection="row" alignItems="center" gap="s" marginBottom="s">
            <Shimmer height={32} width={32} borderRadius={16} />
            <Shimmer height={14} width={80} />
          </Box>
          <Shimmer height={14} width="100%" style={{ marginBottom: 6 }} />
          <Shimmer height={14} width="90%" />
        </Box>

        {/* Chart Skeleton */}
        <Box marginBottom="xl">
          <Box
            backgroundColor="card"
            borderRadius="m"
            borderWidth={1}
            borderColor="muted"
            overflow="hidden"
            height={240}
          >
            <Box
              paddingHorizontal="m"
              paddingTop="m"
              paddingBottom="s"
              flexDirection="row"
              justifyContent="space-between"
            >
              <Shimmer height={12} width={80} />
              <Shimmer height={12} width={100} />
            </Box>
            <Box padding="m">
              <Shimmer height={180} width="100%" />
            </Box>
          </Box>
        </Box>

        {/* Stats Grid Skeleton */}
        <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="xl">
          {[1, 2, 3, 4].map((i) => (
            <Box
              key={i}
              flex={1}
              minWidth="45%"
              backgroundColor="card"
              padding="m"
              borderRadius="m"
              borderWidth={1}
              borderColor="muted"
              height={75}
            >
              <Shimmer height={10} width={60} style={{ marginBottom: 8 }} />
              <Shimmer height={18} width={80} />
            </Box>
          ))}
        </Box>
      </ScrollView>
    </Box>
  );
}
