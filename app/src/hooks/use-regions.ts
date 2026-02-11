import useSWR from "swr";
import { Region } from "@/types/api";

export function useRegions() {
  const { data, error, isLoading } = useSWR<Region[]>("/regions");

  return {
    regions: data || [],
    isLoading,
    isError: error,
  };
}
