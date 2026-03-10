import { useQuery } from "@tanstack/react-query";
import { Region } from "@/types/api";

export function useRegions() {
  const { data, error, isLoading } = useQuery<Region[]>({
    queryKey: ["/regions"],
    staleTime: 3600000,
  });

  return {
    regions: data || [],
    isLoading,
    isError: !!error,
  };
}
