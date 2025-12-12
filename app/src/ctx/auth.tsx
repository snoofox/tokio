import React, {
  useEffect,
  createContext,
  ReactNode,
  useContext,
  useState,
  useCallback,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { User, AuthResult, TokenPair, JwtPayload } from "@/types/auth";
import { jwtDecode } from "jwt-decode";
import { BASE_URL } from "@/utils/cfg";
import { router } from "expo-router";

export interface LoginParams {
  email: string;
  password: string;
}

export interface RegisterParams {
  name: string;
  email: string;
  password: string;
}

interface AuthContextType {
  user: User | null | undefined;
  login: (p: LoginParams) => Promise<AuthResult>;
  register: (p: RegisterParams) => Promise<AuthResult>;
  handleLogout: () => void;
  getAccess: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  const save = useCallback(async (tok: TokenPair) => {
    await AsyncStorage.setItem("token", JSON.stringify(tok));
    const decoded = jwtDecode<User>(tok.access);
    setUser(decoded);
  }, []);

  const handleLogout = useCallback(async () => {
    setUser(null);
    await AsyncStorage.removeItem("token");
    router.replace("/login");
  }, []);

  const doRefresh = useCallback(
    async (ref: string): Promise<string | null> => {
      try {
        const resp = await fetch(`${BASE_URL}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh: ref }),
        });
        if (!resp.ok) {
          handleLogout();
          return null;
        }
        const json: TokenPair = await resp.json();
        await save(json);
        return json.access;
      } catch {
        handleLogout();
        return null;
      }
    },
    [handleLogout, save],
  );

  const getAccess = useCallback(async (): Promise<string | null> => {
    const stored = await AsyncStorage.getItem("token");
    if (!stored) return null;

    const parsed: TokenPair = JSON.parse(stored);
    const now = Date.now() / 1000;
    const decoded = jwtDecode<JwtPayload>(parsed.access);

    if (decoded.exp > now + 10) {
      return parsed.access;
    }

    const refreshDecoded = jwtDecode<JwtPayload>(parsed.refresh);
    if (refreshDecoded.exp <= now) {
      handleLogout();
      return null;
    }

    return doRefresh(parsed.refresh);
  }, [doRefresh, handleLogout]);

  useEffect(() => {
    const getUser = async () => {
      try {
        const stored = await AsyncStorage.getItem("token");
        if (!stored) {
          setUser(null);
          return;
        }
        const parsed: TokenPair = JSON.parse(stored);
        const decoded = jwtDecode<User>(parsed.access);
        setUser(decoded);
      } catch {
        setUser(null);
      }
    };
    getUser();
  }, []);

  const login = async ({
    email,
    password,
  }: LoginParams): Promise<AuthResult> => {
    try {
      const resp = await fetch(`${BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await resp.json();
      if (resp.ok) {
        await save(json as TokenPair);
        return { ok: true };
      }
      return { ok: false, error: json.error || "Login failed" };
    } catch {
      return { ok: false, error: "Network error" };
    }
  };

  const register = async ({
    name,
    email,
    password,
  }: RegisterParams): Promise<AuthResult> => {
    try {
      const resp = await fetch(`${BASE_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const json = await resp.json();
      if (resp.ok) {
        await save(json as TokenPair);
        return { ok: true };
      }
      return { ok: false, error: json.error || "Register failed" };
    } catch {
      return { ok: false, error: "Network error" };
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, login, register, handleLogout, getAccess }}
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
