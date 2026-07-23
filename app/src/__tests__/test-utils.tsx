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
          const url = queryKey[0] as string;
          const response = await http.get(url, {
            params: pageParam ? { page: pageParam } : undefined,
          });
          return response.data;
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
      return <Text>ErrorBoundaryCaught: {this.state.error.message}</Text>;
    }
    return this.props.children;
  }
}

const AllTheProviders = ({ children }: { children: React.ReactNode }) => {
  const queryClient = React.useMemo(() => createTestQueryClient(), []);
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

let renderCount = 0;
const customRender = (ui: React.ReactElement, options?: Omit<RenderOptions, "wrapper">) => {
  renderCount++;
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <AllTheProviders key={`wrapper-${renderCount}`}>{children}</AllTheProviders>
  );
  return render(ui, { wrapper: Wrapper, ...options });
};

export * from "@testing-library/react-native";
export { customRender as render };
