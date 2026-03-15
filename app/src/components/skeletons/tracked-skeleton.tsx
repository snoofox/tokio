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
          flexDirection="row"
          alignItems="center"
        >
          <Shimmer width={60} height={60} borderRadius={8} />
          <Box flex={1} marginLeft="m">
            <Box marginBottom="s">
              <Shimmer width="80%" height={18} />
            </Box>
            <Shimmer width="60%" height={12} />
          </Box>
          <Shimmer width={24} height={24} borderRadius={12} />
        </Box>
      ))}
    </Box>
  );
}
