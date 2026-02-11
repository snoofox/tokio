import useSWR from "swr";
import { Region } from "@/types/api";

export function useRegions() {
  const { data, error, isLoading } = useSWR<Region[]>("/regions", {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    dedupingInterval: 3600000,
  });

  return {
    regions: data || [],
    isLoading,
    isError: error,
  };
}
