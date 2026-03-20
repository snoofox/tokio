import { QueryClient } from "@tanstack/react-query";
import http from "@/utils/http";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      refetchOnWindowFocus: false,
      queryFn: async ({ queryKey }) => {
        const url = queryKey[0] as string;
        const response = await http.get(url);
        return response.data;
      },
    },
  },
});
