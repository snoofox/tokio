import React, {
  useEffect,
  createContext,
  ReactNode,
  useContext,
  useState,
  useCallback,
  useRef,
} from "react";
import { AppState } from "react-native";
import * as storage from "@/utils/storage";
import { User, AuthResult, TokenPair } from "@/types/auth";
import { router } from "expo-router";
import http, { setLogoutEmitter } from "@/utils/http";
import { queryClient } from "@/utils/query";

export type { User, AuthResult } from "@/types/auth";

export class LogoutEventEmitter {
  private listeners: (() => void)[] = [];

  subscribe(listener: () => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  emit() {
    this.listeners.forEach((listener) => listener());
  }
}

export const logoutEmitter = new LogoutEventEmitter();

setLogoutEmitter(logoutEmitter);

export interface LoginParams {
  email: string;
  password: string;
}

export interface RegisterParams {
  name: string;
  email: string;
  password: string;
  age?: number;
  gender?: string;
  region?: string;
  pics?: string[];
}

interface AuthContextType {
  user: User | null | undefined;
  accessToken: string | null;
  login: (p: LoginParams) => Promise<AuthResult>;
  register: (p: RegisterParams) => Promise<AuthResult>;
  handleLogout: () => void;
  refreshUser: () => Promise<boolean>;
  updateProfile: (data: {
    Name?: string;
    Age?: number;
    Gender?: string;
    Region?: string;
    Avatar?: string;
    Pics?: string[] | string;
    Notify?: boolean;
  }) => Promise<AuthResult>;
  deleteAccount: () => Promise<AuthResult>;
  sendVerificationEmail: () => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const verifyingAt = useRef<number | null>(null);

  const handleLogout = useCallback(async () => {
    try {
      const tokens = await storage.getItem("token");
      const s = tokens ? JSON.parse(tokens) : null;
      if (s.refresh) await http.post("/auth/logout", { refresh: s.refresh });
    } catch (e) {
      console.error(e);
    } finally {
      setUser(null);
      setAccessToken(null);

      queryClient.clear();

      await storage.deleteItem("token");
      await storage.deleteItem("user");

      router.replace("/login");
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<boolean> => {
    try {
      const response = await http.get("/auth/me");
      const userData = response.data as User;
      await storage.setItem("user", JSON.stringify(userData));
      setUser(userData);
      return true;
    } catch {
      return false;
    }
  }, []);

  const storeTokens = useCallback(async (tokens: TokenPair) => {
    await storage.setItem("token", JSON.stringify(tokens));
    setAccessToken(tokens.access);
  }, []);

  const updateProfile = async (data: {
    Name?: string;
    Age?: number;
    Gender?: string;
    Region?: string;
    Avatar?: string;
    Pics?: string[] | string;
    Notify?: boolean;
  }): Promise<AuthResult> => {
    try {
      const payload = {
        name: data.Name,
        age: data.Age,
        gender: data.Gender,
        region: data.Region,
        avatar: data.Avatar,
        pics: data.Pics,
        notify: data.Notify,
      };
      const response = await http.put("/auth/me", payload);
      const userData = response.data as User;
      await storage.setItem("user", JSON.stringify(userData));
      setUser(userData);
      return { ok: true };
    } catch (error) {
      const err = error as {
        response?: { status?: number; data?: { error?: string } };
        message?: string;
      };
      const message = err.response?.data?.error || err.message || "Update failed";
      return { ok: false, error: message, status: err.response?.status };
    }
  };

  const deleteAccount = async (): Promise<AuthResult> => {
    try {
      await http.delete("/auth/me");

      setUser(null);
      setAccessToken(null);

      queryClient.clear();

      await storage.deleteItem("token");
      await storage.deleteItem("user");

      router.replace("/login");
      return { ok: true };
    } catch (error) {
      const err = error as {
        response?: { status?: number; data?: { error?: string } };
        message?: string;
      };
      const message = err.response?.data?.error || err.message || "Delete account failed";
      return { ok: false, error: message, status: err.response?.status };
    }
  };

  const sendVerificationEmail = async (): Promise<AuthResult> => {
    try {
      await http.post("/auth/verify-email");
      verifyingAt.current = Date.now();
      return { ok: true };
    } catch (error) {
      const err = error as {
        response?: { status?: number; data?: { error?: string; retry_after?: number } };
        message?: string;
      };
      const message =
        err.response?.data?.error || err.message || "Failed to send verification email";
      return {
        ok: false,
        error: message,
        status: err.response?.status,
        retryAfter: err.response?.data?.retry_after,
      };
    }
  };

  const userRef = useRef(user);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      const u = userRef.current;
      if (!u || u.Verified) {
        verifyingAt.current = null;
        return;
      }
      const t = verifyingAt.current;
      if (!t || Date.now() - t > 24 * 60 * 60 * 1000) return;
      refreshUser();
    });
    return () => sub.remove();
  }, [refreshUser]);

  useEffect(() => {
    const getUser = async () => {
      try {
        const storedToken = await storage.getItem("token");
        if (!storedToken) {
          setUser(null);
          return;
        }

        const parsedToken: TokenPair = JSON.parse(storedToken);
        setAccessToken(parsedToken.access);

        const storedUser = await storage.getItem("user");
        if (storedUser) {
          setUser(JSON.parse(storedUser));
        }

        const ok = await refreshUser();
        if (!ok) {
          await handleLogout();
        }
      } catch {
        setUser(null);
        setAccessToken(null);
      }
    };
    getUser();

    const unsubscribe = logoutEmitter.subscribe(() => {
      handleLogout();
    });

    return unsubscribe;
  }, [handleLogout, refreshUser]);

  const login = async ({ email, password }: LoginParams): Promise<AuthResult> => {
    try {
      const response = await http.post<TokenPair>("/auth/login", { email, password });
      await storeTokens(response.data);

      const ok = await refreshUser();
      if (!ok) {
        await handleLogout();
        return { ok: false, error: "Could not load user data. Please try again." };
      }

      return { ok: true };
    } catch (error) {
      const err = error as {
        response?: { status?: number; data?: { error?: string } };
        message?: string;
      };
      const message = err.response?.data?.error || err.message || "Login failed";
      return { ok: false, error: message, status: err.response?.status };
    }
  };

  const register = async ({
    name,
    email,
    password,
    age,
    gender,
    region,
    pics,
  }: RegisterParams): Promise<AuthResult> => {
    try {
      const payload: Record<string, unknown> = { name, email, password };
      if (age !== undefined) payload.age = age;
      if (gender) payload.gender = gender;
      if (region) payload.region = region;
      if (pics) payload.pics = pics;

      const response = await http.post<TokenPair>("/auth/register", payload);
      await storeTokens(response.data);

      const ok = await refreshUser();
      if (!ok) {
        await handleLogout();
        return { ok: false, error: "Could not load user data. Please try again." };
      }

      return { ok: true };
    } catch (error) {
      const err = error as {
        response?: { status?: number; data?: { error?: string } };
        message?: string;
      };
      const message = err.response?.data?.error || err.message || "Register failed";
      return { ok: false, error: message, status: err.response?.status };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        login,
        register,
        handleLogout,
        refreshUser,
        updateProfile,
        deleteAccount,
        sendVerificationEmail,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const c = useContext(AuthContext);
  if (!c) throw new Error("useAuth must be used within AuthProvider");
  return c;
};
