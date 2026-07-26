import React from "react";
import { render, RenderOptions } from "@testing-library/react-native";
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
          } catch (err: unknown) {
            const error = err as {
              isAxiosError?: boolean;
              response?: { status?: number; data?: { error?: string } };
            };
            if (error?.isAxiosError && !error.response) {
              throw { type: "network" };
            }
            if (error?.response?.status === 401) throw { type: "unauthorized" };
            if (error?.response?.status === 403) throw { type: "forbidden" };
            if (error?.response?.status === 404) throw { type: "not_found" };
            if (error?.response?.status === 504) throw { type: "timeout" };
            const msg = error?.response?.data?.error || "Something went wrong";
            throw { type: "server", message: msg };
          }
        },
      },
      mutations: {
        retry: false,
      },
    },
  });

import { Text } from "react-native";
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      console.log("ERROR BOUNDARY CAUGHT:", this.state.error);
      return <Text>ErrorBoundaryCaught: {this.state.error.message}</Text>;
    }
    return this.props.children;
  }
}

const AllTheProviders = ({
  children,
  queryClient,
}: {
  children: React.ReactNode;
  queryClient: QueryClient;
}) => {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <RestyleThemeProvider theme={lightTheme}>
            <BottomSheetModalProvider>
              <ErrorBoundary>{children}</ErrorBoundary>
            </BottomSheetModalProvider>
          </RestyleThemeProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
};

const customRender = (ui: React.ReactElement, options?: Omit<RenderOptions, "wrapper">) => {
  const queryClient = createTestQueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <AllTheProviders queryClient={queryClient}>{children}</AllTheProviders>
  );
  return render(ui, { wrapper: Wrapper, ...options });
};

export * from "@testing-library/react-native";
export { customRender as render };
