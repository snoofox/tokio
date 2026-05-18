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

const isDecodable = (token: string): boolean => {
  try {
    jwtDecode<JwtPayload>(token);
    return true;
  } catch {
    return false;
  }
};

export const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const tokens = await getTokens();
  if (!tokens?.access || !isDecodable(tokens.access)) return {};
  return { Authorization: `Bearer ${tokens.access}` };
};

http.interceptors.request.use(
  async (cfg: InternalAxiosRequestConfig) => {
    const isAuthPath =
      cfg.url?.includes("/auth/login") ||
      cfg.url?.includes("/auth/register") ||
      cfg.url?.includes("/auth/refresh") ||
      cfg.url?.includes("/auth/logout");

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
  if (!tokens?.refresh) {
    logoutEmitter?.emit();
    return Promise.reject(failedReq);
  }

  try {
    const { data } = await axios.post<TokenPair>(`${BASE_URL}/auth/refresh`, {
      refresh: tokens.refresh,
    });
    await storage.setItem("token", JSON.stringify(data));
    return Promise.resolve();
  } catch (err) {
    const status = (err as AxiosError).response?.status;
    if (status === 400 || status === 401 || status === 403) logoutEmitter?.emit();
    return Promise.reject(failedReq);
  }
};

createAuthRefreshInterceptor(http, refreshAuthLogic, {
  shouldRefresh: (err) => {
    if (err.response?.status !== 401) return false;
    const url = err.config?.url || "";
    return (
      !url.includes("/auth/login") &&
      !url.includes("/auth/register") &&
      !url.includes("/auth/refresh")
    );
  },
  deduplicateRefresh: true, // queues parallel 401s, fires one refresh
});

export default http;
