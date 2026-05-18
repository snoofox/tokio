import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import createAuthRefreshInterceptor from "axios-auth-refresh";
import * as storage from "./storage";
import { jwtDecode } from "jwt-decode";
import { BASE_URL } from "./cfg";
import { TokenPair, JwtPayload } from "@/types/auth";
import { logoutEmitter } from "@/ctx/auth";

const http = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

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
    if (!cfg.skipAuth) {
      const headers = await getAuthHeaders();
      if (headers.Authorization) cfg.headers.set("Authorization", headers.Authorization);
    }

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
    const { data } = await axios.post<TokenPair>(
      `${BASE_URL}/auth/refresh`,
      {
        refresh: tokens.refresh,
      },
      { skipAuthRefresh: true },
    );
    await storage.setItem("token", JSON.stringify(data));
    return Promise.resolve();
  } catch (err) {
    const status = (err as AxiosError).response?.status;
    if (status === 400 || status === 401 || status === 500) logoutEmitter?.emit();
    return Promise.reject(failedReq);
  }
};

createAuthRefreshInterceptor(http, refreshAuthLogic, {
  shouldRefresh: (err) => {
    if (err.response?.status !== 401) return false;
    const header = err.response.headers["www-authenticate"] ?? "";
    return header.includes("invalid_token");
  },
  deduplicateRefresh: true,
});

export default http;
