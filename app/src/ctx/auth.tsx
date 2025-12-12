import React, {
  useEffect,
  createContext,
  ReactNode,
  useContext,
  useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { jwtDecode } from "jwt-decode";
import { BASE_URL } from "@/utils/cfg";
import { router } from "expo-router";

export interface User {
  id: number;
  name: string;
  email: string;
  password: string;
  pic: string;
  age: number;
  gender: string;
  pref: Record<string, unknown>;
  access: string;
  refresh: string;
}

interface AuthContextType {
  user: User | null | undefined;
  login: (p: {
    email: string;
    password: string;
  }) => Promise<
    | { ok: true; data: { access: string; refresh: string } }
    | { ok: false; error: string }
  >;
  register: (p: {
    name: string;
    email: string;
    password: string;
  }) => Promise<
    | { ok: true; data: { access: string; refresh: string } }
    | { ok: false; error: string }
  >;
  handleLogout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    const fetchUser = async () => {
      const tok = await AsyncStorage.getItem("token");
      if (!tok) return setUser(null);
      try {
        const parsed = JSON.parse(tok);
        const decoded = jwtDecode<User>(parsed.access);
        setUser({ ...decoded, access: parsed.access, refresh: parsed.refresh });
      } catch {
        setUser(null);
      }
    };
    fetchUser();
  }, []);

  const save = async (tok: { access: string; refresh: string }) => {
    await AsyncStorage.setItem("token", JSON.stringify(tok));
    const decoded = jwtDecode<User>(tok.access);
    setUser({ ...decoded, access: tok.access, refresh: tok.refresh });
  };

  const login = async ({
    email,
    password,
  }: {
    email: string;
    password: string;
  }) => {
    try {
      const resp = await fetch(`${BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await resp.json();
      if (resp.ok) {
        await save(json);
        return { ok: true as const, data: json };
      }
      return {
        ok: false as const,
        error: (json.error || "Login failed") as string,
      };
    } catch {
      return { ok: false as const, error: "Network error" };
    }
  };

  const register = async ({
    name,
    email,
    password,
  }: {
    name: string;
    email: string;
    password: string;
  }) => {
    try {
      const resp = await fetch(`${BASE_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const json = await resp.json();
      if (resp.ok) {
        await save(json);
        return { ok: true as const, data: json };
      }
      return { ok: false as const, error: json.error || "Register failed" };
    } catch {
      return { ok: false as const, error: "Network error" };
    }
  };

  const handleLogout = async () => {
    try {
      setUser(null);
      await AsyncStorage.removeItem("token");
      router.replace("/login");
    } catch (error) {
      console.log("LOGOUT ERROR:", error);
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, register, handleLogout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const c = useContext(AuthContext);
  if (!c) throw new Error("useAuth must be used within AuthProvider");
  return c;
};
