import React, { memo } from "react";
import { Box, Text } from "@/components/ui/primitives";
import StarRating from "@/components/review-stars";

interface RatingSummaryProps {
  average: number;
  total: number;
  counts: Record<number, number>;
}

const RatingSummary = memo(({ average, total, counts }: RatingSummaryProps) => {
  if (total === 0) return null;

  const maxCount = Math.max(...Object.values(counts), 1);

  return (
    <Box paddingHorizontal="l" marginBottom="l">
      <Box flexDirection="row" alignItems="center" gap="l">
        <Box alignItems="center">
          <Text variant="header" fontSize={42} fontWeight="800" color="foreground">
            {average.toFixed(1)}
          </Text>
          <StarRating rating={Math.round(average)} size={16} readonly />
          <Text variant="caption" color="mutedForeground" fontSize={12} marginTop="xs">
            {total} {total === 1 ? "review" : "reviews"}
          </Text>
        </Box>

        <Box flex={1} gap="xs">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = counts[star] || 0;
            const pct = total > 0 ? (count / maxCount) * 100 : 0;
            return (
              <Box key={star} flexDirection="row" alignItems="center" gap="s">
                <Text variant="caption" fontSize={12} color="mutedForeground" style={{ width: 12 }}>
                  {star}
                </Text>
                <Box
                  flex={1}
                  height={6}
                  backgroundColor="muted"
                  borderRadius="full"
                  overflow="hidden"
                >
                  <Box
                    style={{ width: `${pct}%` }}
                    height="100%"
                    backgroundColor="primary"
                    borderRadius="full"
                  />
                </Box>
                <Text
                  variant="caption"
                  fontSize={11}
                  color="mutedForeground"
                  style={{ width: 20 }}
                  textAlign="right"
                >
                  {count}
                </Text>
              </Box>
            );
          })}
        </Box>
      </Box>
    </Box>
  );
});
RatingSummary.displayName = "RatingSummary";
export default RatingSummary;
