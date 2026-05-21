import React, { useEffect, createContext, ReactNode, useContext, useRef } from "react";
import { AppState } from "react-native";
import { User } from "@/types/auth";
import { experimental_createQueryPersister } from "@tanstack/query-persist-client-core";
import { useQuery } from "@tanstack/react-query";
import { authStorage } from "@/libs/storage";
import { queryClient } from "@/libs/query";
import { router } from "expo-router";
import http from "@/libs/http";

export type { User, AuthResult } from "@/types/auth";

import { logoutEmitter } from "@/utils/logout";

interface AuthContextType {
  user: User | undefined;
  isPending: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const { persisterFn } = experimental_createQueryPersister({
  storage: authStorage,
});

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const verifyingAt = useRef<number | null>(null);

  const {
    data: user,
    isPending,
    refetch,
  } = useQuery<User>({
    queryKey: ["/auth/me"],
    persister: persisterFn,
  });

  useEffect(() => {
    if (user && !user.Verified && verifyingAt.current === null) {
      verifyingAt.current = Date.now();
    }
  }, [user]);

  useEffect(() => {
    const unsub = logoutEmitter.subscribe(async () => {
      const tokens = await authStorage.getTokens();

      if (tokens?.refresh) {
        await http.post("/auth/logout", { refresh: tokens.refresh }, { skipAuth: true });
      }

      await authStorage.clear();
      queryClient.clear();
      router.replace("/login");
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

  return <AuthContext.Provider value={{ user, isPending }}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const c = useContext(AuthContext);
  if (!c) throw new Error("useAuth must be used within AuthProvider");
  return c;
};
