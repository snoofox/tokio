import React, { ReactElement } from "react";
import { render, RenderOptions, act } from "@testing-library/react-native";
import { ThemeProvider as RestyleThemeProvider } from "@shopify/restyle";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import lightTheme from "@/theme";
import { ThemeProvider } from "@/ctx/theme";

import http from "@/libs/http";

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        queryFn: async ({ queryKey, pageParam }) => {
          try {
            const url = queryKey[0] as string;
            const response = await http.get(url, {
              params: pageParam ? { page: pageParam } : undefined,
            });
            return response.data;
          } catch (err: any) {
            throw err;
          }
        },
      },
      mutations: {
        retry: false,
      },
    },
  });

let queryClient: QueryClient;

beforeEach(() => {
  queryClient = createTestQueryClient();
});

afterEach(async () => {
  await act(async () => {
    queryClient.clear();
  });
});

const AllTheProviders = ({ children }: { children: React.ReactNode }) => {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <RestyleThemeProvider theme={lightTheme}>
            <BottomSheetModalProvider>{children}</BottomSheetModalProvider>
          </RestyleThemeProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
};

const customRender = (ui: ReactElement, options?: Omit<RenderOptions, "wrapper">) =>
  render(ui, { wrapper: AllTheProviders, ...options });

export * from "@testing-library/react-native";
export { customRender as render };
