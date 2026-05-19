import { QueryClient } from "@tanstack/react-query";
import { AxiosError, isAxiosError } from "axios";
import { QueryError } from "@/types/api";
import http from "@/utils/http";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      refetchOnWindowFocus: false,
      queryFn: async ({ queryKey }) => {
        try {
          const url = queryKey[0] as string;
          const response = await http.get(url);
          return response.data;
        } catch (err) {
          if (isAxiosError(err) && !err.response) {
            throw { type: "network" } satisfies QueryError;
          }

          const axiosErr = err as AxiosError<{ error: string }>;
          const msg = axiosErr.response?.data?.error || "Something went wrong";
          throw { type: "server", message: msg } satisfies QueryError;
        }
      },
    },
  },
});
