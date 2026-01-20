import React, {
  useEffect,
  createContext,
  ReactNode,
  useContext,
  useState,
  useCallback,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { User, AuthResult, TokenPair } from "@/types/auth";
import { jwtDecode } from "jwt-decode";
import { router } from "expo-router";
import http, { setLogoutEmitter } from "@/utils/http";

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
  pics?: string[];
  pref?: string;
}

interface AuthContextType {
  user: User | null | undefined;
  accessToken: string | null;
  login: (p: LoginParams) => Promise<AuthResult>;
  register: (p: RegisterParams) => Promise<AuthResult>;
  handleLogout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  const save = useCallback(async (tok: TokenPair) => {
    await AsyncStorage.setItem("token", JSON.stringify(tok));
    const decoded = jwtDecode<User>(tok.access);
    setUser(decoded);
    setAccessToken(tok.access);
  }, []);

  const handleLogout = useCallback(async () => {
    setUser(null);
    setAccessToken(null);
    await AsyncStorage.removeItem("token");
    router.replace("/login");
  }, []);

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
        setAccessToken(parsed.access);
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
  }, [handleLogout]);

  const login = async ({
    email,
    password,
  }: LoginParams): Promise<AuthResult> => {
    try {
      const response = await http.post("/auth/login", { email, password });
      await save(response.data as TokenPair);
      return { ok: true };
    } catch (error) {
      const err = error as {
        response?: { data?: { error?: string } };
        message?: string;
      };
      const message =
        err.response?.data?.error || err.message || "Login failed";
      return { ok: false, error: message };
    }
  };

  const register = async ({
    name,
    email,
    password,
    age,
    gender,
    pics,
    pref,
  }: RegisterParams): Promise<AuthResult> => {
    try {
      interface RegisterPayload {
        name: string;
        email: string;
        password: string;
        age?: number;
        gender?: string;
        pics?: string[];
        pref?: string;
      }

      const payload: RegisterPayload = { name, email, password };

      if (age !== undefined) payload.age = age;
      if (gender) payload.gender = gender;
      if (pics) payload.pics = pics;
      if (pref) payload.pref = pref;

      const response = await http.post("/auth/register", payload);
      await save(response.data as TokenPair);
      return { ok: true };
    } catch (error) {
      const err = error as {
        response?: { data?: { error?: string } };
        message?: string;
      };
      const message =
        err.response?.data?.error || err.message || "Register failed";
      return { ok: false, error: message };
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, accessToken, login, register, handleLogout }}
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
