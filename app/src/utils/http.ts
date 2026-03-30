import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import createAuthRefreshInterceptor from "axios-auth-refresh";
import * as storage from "./storage";
import { jwtDecode } from "jwt-decode";
import { BASE_URL } from "./cfg";
import { TokenPair, JwtPayload } from "@/types/auth";

const http = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

interface LogoutEmitter {
  emit(): void;
}
let logoutEmitter: LogoutEmitter | null = null;
export const setLogoutEmitter = (e: LogoutEmitter) => {
  logoutEmitter = e;
};

const getTokens = async (): Promise<TokenPair | null> => {
  try {
    const s = await storage.getItem("token");
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
};

const isExpired = (token: string, bufSecs = 0): boolean => {
  try {
    return jwtDecode<JwtPayload>(token).exp <= Date.now() / 1000 + bufSecs;
  } catch {
    return true;
  }
};

export const getAuthHeaders = async (): Promise<Record<string, string>> => {
  let tokens = await getTokens();
  if (!tokens?.access) return {};

  if (isExpired(tokens.access, 30)) {
    if (!tokens.refresh || isExpired(tokens.refresh, 0)) {
      logoutEmitter?.emit();
      return {};
    }
    try {
      const { data } = await axios.post<TokenPair>(`${BASE_URL}/auth/refresh`, {
        refresh: tokens.refresh,
      });
      await storage.setItem("token", JSON.stringify(data));
      tokens = data;
    } catch {
      logoutEmitter?.emit();
      return {};
    }
  }

  return { Authorization: `Bearer ${tokens.access}` };
};

http.interceptors.request.use(
  async (cfg: InternalAxiosRequestConfig) => {
    const isAuthPath =
      cfg.url?.includes("/auth/login") ||
      cfg.url?.includes("/auth/register") ||
      cfg.url?.includes("/auth/refresh");

    if (!isAuthPath) {
      const headers = await getAuthHeaders();
      if (headers.Authorization) cfg.headers.set("Authorization", headers.Authorization);
    }

    const isFormData = cfg.data instanceof FormData || typeof cfg.data?.append === "function";
    if (isFormData) cfg.headers.delete("Content-Type");

    return cfg;
  },
  (err) => Promise.reject(err),
);

const refreshAuthLogic = async (failedReq: AxiosError) => {
  const tokens = await getTokens();
  if (!tokens || isExpired(tokens.refresh, 0)) {
    logoutEmitter?.emit();
    return Promise.reject(failedReq);
  }
  try {
    const { data } = await axios.post<TokenPair>(`${BASE_URL}/auth/refresh`, {
      refresh: tokens.refresh,
    });
    await storage.setItem("token", JSON.stringify(data));
    // No need to set headers here — request interceptor re-reads storage on retry
    return Promise.resolve();
  } catch {
    logoutEmitter?.emit();
    return Promise.reject(failedReq);
  }
};

createAuthRefreshInterceptor(http, refreshAuthLogic, {
  shouldRefresh: (err) => {
    const url = err.config?.url || "";
    return (
      !url.includes("/auth/login") &&
      !url.includes("/auth/register") &&
      !url.includes("/auth/refresh")
    );
  },
});

export default http;
