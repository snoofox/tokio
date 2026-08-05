import React, { useEffect, useState, createContext, ReactNode, useContext } from "react";
import { User, TokenPair } from "@/types/auth";
import { useQuery } from "@tanstack/react-query";
import { experimental_createQueryPersister } from "@tanstack/query-persist-client-core";
import { authStorage, appStorage } from "@/libs/storage";
import { queryClient } from "@/libs/query";
import { router } from "expo-router";
import http from "@/libs/http";

export type { User, AuthResult } from "@/types/auth";

import { logoutEmitter } from "@/utils/logout";

type AuthState = "loading" | "authenticated" | "unauthenticated";

interface AuthContextType {
  user: User | undefined;
  status: AuthState;
  isFetchingUser: boolean;
  authenticate: (tokens: TokenPair) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const { persisterFn } = experimental_createQueryPersister({ storage: appStorage });

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<AuthState>("loading");

  useEffect(() => {
    authStorage.getAuthenticated().then((val) => {
      setStatus(val ? "authenticated" : "unauthenticated");
    });
  }, []);

  const { data: user, isFetching: isFetchingUser } = useQuery<User>({
    queryKey: ["/auth/me"],
    enabled: status === "authenticated",
    persister: persisterFn,
    refetchOnWindowFocus: false,
    staleTime: 0,
  });

  useEffect(() => {
    const unsub = logoutEmitter.subscribe(async () => {
      try {
        const tokens = await authStorage.getTokens();

        if (tokens?.refresh) {
          await http.post("/auth/logout", { refresh: tokens.refresh }, { skipAuthRefresh: true });
        }
      } catch {
        // ignore silently, the token is already invalid
      } finally {
        await queryClient.cancelQueries();
        queryClient.clear();
        await authStorage.clear();
        setStatus("unauthenticated");
        router.replace("/login");
      }
    });
    return unsub;
  }, []);

  const authenticate = (tokens: TokenPair) => {
    authStorage.setTokens(tokens);
    authStorage.setAuthenticated(true);
    setStatus("authenticated");
  };

  return (
    <AuthContext.Provider value={{ user, status, isFetchingUser, authenticate }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const c = useContext(AuthContext);
  if (!c) throw new Error("useAuth must be used within AuthProvider");
  return c;
};
