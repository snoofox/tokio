import React, { useEffect, useState, createContext, ReactNode, useContext, useRef } from "react";
import { AppState } from "react-native";
import { User, TokenPair } from "@/types/auth";
import { useQuery } from "@tanstack/react-query";
import { experimental_createQueryPersister } from "@tanstack/query-persist-client-core";
import { authStorage } from "@/libs/storage";
import { queryClient } from "@/libs/query";
import { router } from "expo-router";
import http from "@/libs/http";

export type { User, AuthResult } from "@/types/auth";

import { logoutEmitter } from "@/utils/logout";

type AuthState = "loading" | "authenticated" | "unauthenticated";

interface AuthContextType {
  user: User | undefined;
  status: AuthState;
  authenticate: (tokens: TokenPair) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const { persisterFn } = experimental_createQueryPersister({ storage: authStorage });

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<AuthState>("loading");
  const verifyingAt = useRef<number | null>(null);

  useEffect(() => {
    authStorage.getAuthenticated().then((val) => {
      setStatus(val ? "authenticated" : "unauthenticated");
    });
  }, []);

  const { data: user, refetch } = useQuery<User>({
    queryKey: ["/auth/me"],
    enabled: status === "authenticated",
    persister: persisterFn,
  });

  useEffect(() => {
    if (user && !user.Verified && verifyingAt.current === null) {
      verifyingAt.current = Date.now();
    }
  }, [user]);

  useEffect(() => {
    const unsub = logoutEmitter.subscribe(async () => {
      try {
        const tokens = await authStorage.getTokens();

        if (tokens?.refresh) {
          await http.post("/auth/logout", { refresh: tokens.refresh }, { skipAuth: true });
        }
      } catch {
        console.error("failed to logout");
      } finally {
        await authStorage.clear();
        setStatus("unauthenticated");
        queryClient.clear();
        router.replace("/login");
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      if (!user || user.Verified) {
        verifyingAt.current = null;
        return;
      }
      const t = verifyingAt.current;
      if (!t || Date.now() - t > 24 * 60 * 60 * 1000) return;
      refetch();
    });
    return () => sub.remove();
  }, [user, refetch]);

  const authenticate = (tokens: TokenPair) => {
    authStorage.setTokens(tokens);
    authStorage.setAuthenticated(true);
    setStatus("authenticated");
  };

  return (
    <AuthContext.Provider value={{ user, status, authenticate }}>{children}</AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const c = useContext(AuthContext);
  if (!c) throw new Error("useAuth must be used within AuthProvider");
  return c;
};
