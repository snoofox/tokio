import { QueryClient } from "@tanstack/react-query";
import { AxiosError, isAxiosError } from "axios";
import { AnyError } from "@/types/api";
import http from "@/libs/http";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      queryFn: async ({ queryKey, pageParam }) => {
        try {
          const url = queryKey[0] as string;
          const response = await http.get(url, {
            params: pageParam ? { page: pageParam } : undefined,
          });
          return response.data;
        } catch (err) {
          if (isAxiosError(err) && !err.response) {
            throw { type: "network" } satisfies AnyError;
          }

          const axErr = err as AxiosError<{ error: string }>;
          if (axErr.response?.status === 401) throw { type: "unauthorized" } satisfies AnyError;
          if (axErr.response?.status === 403) throw { type: "forbidden" } satisfies AnyError;
          if (axErr.response?.status === 404) throw { type: "not_found" } satisfies AnyError;
          if (axErr.response?.status === 504) throw { type: "timeout" } satisfies AnyError;

          const msg = axErr.response?.data?.error || "Something went wrong";
          throw { type: "server", message: msg } satisfies AnyError;
        }
      },
    },
  },
});
