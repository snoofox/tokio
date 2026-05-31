import { QueryClient } from "@tanstack/react-query";
import { AxiosError, isAxiosError } from "axios";
import http from "@/lib/http";

export interface AnyError {
  type: "network" | "unauthorized" | "forbidden" | "not_found" | "server";
  message?: string;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      queryFn: async ({ queryKey, pageParam }) => {
        try {
          const url = queryKey[0] as string;
          const params: Record<string, unknown> = {};
          if (pageParam !== undefined) params.page = pageParam;
          
          if (queryKey[1] && typeof queryKey[1] === "object") {
            Object.assign(params, queryKey[1]);
          }

          const response = await http.get(url, { params });
          return response.data;
        } catch (err) {
          if (isAxiosError(err) && !err.response) {
            throw { type: "network" } as AnyError;
          }

          const axErr = err as AxiosError<{ error: string }>;
          if (axErr.response?.status === 401) throw { type: "unauthorized" } as AnyError;
          if (axErr.response?.status === 403) throw { type: "forbidden" } as AnyError;
          if (axErr.response?.status === 404) throw { type: "not_found" } as AnyError;

          const msg = axErr.response?.data?.error || "Something went wrong";
          throw { type: "server", message: msg } as AnyError;
        }
      },
    },
  },
});
