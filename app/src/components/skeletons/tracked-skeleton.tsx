import React from "react";
import { Box } from "@/components/ui/primitives";
import { Shimmer } from "@/components/ui/shimmer";

export default function TrackedSkeleton() {
  return (
    <Box flex={1}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Box
          key={i}
          backgroundColor="card"
          marginBottom="m"
          borderRadius="m"
          padding="m"
          borderWidth={1}
          borderColor="muted"
        >
          <Box flexDirection="row" alignItems="center">
            {/* Thumbnail */}
            <Box width={64} height={64} borderRadius="m" backgroundColor="muted" overflow="hidden">
              <Shimmer width="100%" height="100%" borderRadius={0} />
            </Box>

            {/* Info */}
            <Box flex={1} marginLeft="m">
              <Box marginBottom="xs">
                <Shimmer width="90%" height={14} style={{ marginBottom: 4 }} />
                <Shimmer width="60%" height={14} />
              </Box>
              <Box flexDirection="row" alignItems="center" gap="s" marginTop="xs">
                <Shimmer width={60} height={14} />
                <Box width={3} height={3} borderRadius="full" backgroundColor="mutedForeground" />
                <Shimmer width={80} height={14} />
              </Box>
            </Box>

            {/* Status */}
            <Box marginLeft="s">
              <Shimmer width={32} height={32} borderRadius={16} />
            </Box>
          </Box>

          <Box marginTop="m">
            <Box flexDirection="row" justifyContent="space-between" marginBottom="xs">
              <Shimmer width={80} height={10} />
              <Shimmer width={40} height={10} />
            </Box>
            <Shimmer width="100%" height={3} borderRadius={2} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}
