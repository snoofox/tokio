import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { authStorage } from "@/lib/storage";
import { queryClient } from "@/lib/query";
import { useNavigate } from "react-router-dom";
import http from "@/lib/http";
import { logoutEmitter } from "@/utils/logout";

export interface User {
  ID: number;
  Name: string;
  Email: string;
  Role: string;
  [key: string]: unknown;
}

export interface TokenPair {
  access: string;
  refresh: string;
}

type AuthState = "loading" | "authenticated" | "unauthenticated";

interface AuthContextType {
  user: User | undefined;
  status: AuthState;
  isLoading: boolean;
  authenticate: (tokens: TokenPair) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<AuthState>("loading");
  const navigate = useNavigate();

  useEffect(() => {
    authStorage.getTokens().then((val) => {
      setStatus(val ? "authenticated" : "unauthenticated");
    });
  }, []);

  const { data: userData, isLoading: isUserLoading } = useQuery<{ user?: User } & Partial<User>>({
    queryKey: ["/auth/me"],
    enabled: status === "authenticated",
  });
  const user = userData?.user ?? (userData && "ID" in userData ? (userData as User) : undefined);
  const isLoading = status === "loading" || (status === "authenticated" && isUserLoading);

  useEffect(() => {
    const unsub = logoutEmitter.subscribe(async () => {
      try {
        const tokens = await authStorage.getTokens();
        if (tokens?.refresh) {
          await http.post("/auth/logout", { refresh: tokens.refresh }, { skipAuthRefresh: true } as unknown);
        }
      } catch (e) {
        console.error("logout failed", e);
      } finally {
        await authStorage.clear();
        setStatus("unauthenticated");
        queryClient.clear();
        navigate("/login");
      }
    });
    return unsub;
  }, [navigate]);

  const authenticate = (tokens: TokenPair) => {
    authStorage.setTokens(tokens);
    setStatus("authenticated");
  };

  const logout = () => {
    logoutEmitter.emit();
  };

  return (
    <AuthContext.Provider value={{ user, status, isLoading, authenticate, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
