import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import createAuthRefreshInterceptor from "axios-auth-refresh";
import { jwtDecode } from "jwt-decode";
import { BASE_URL } from "@/utils/cfg";
import { TokenPair } from "@/types/auth";
import { logoutEmitter } from "@/utils/logout";
import { authStorage } from "./storage";

const http = axios.create({
  baseURL: BASE_URL,
  timeout: 15_000,
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const tokens = await authStorage.getTokens();
  if (!tokens?.refresh || !tokens?.access) {
    logoutEmitter?.emit();
    return {};
  }

  const { exp } = jwtDecode(tokens.access);
  if ((exp ?? 0) * 1000 - Date.now() > 60_000) {
    return { Authorization: `Bearer ${tokens.access}` };
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { data } = await axios.post<TokenPair>(`${BASE_URL}/auth/refresh`, {
        refresh: tokens.refresh,
      });
      await authStorage.setTokens(data);
      return { Authorization: `Bearer ${data.access}` };
    } catch (err) {
      const status = (err as AxiosError).response?.status;
      if (status === 400 || status === 401) {
        logoutEmitter?.emit();
        return {};
      }
      if (attempt < 3) await sleep(1000);
    }
  }

  logoutEmitter?.emit();
  return {};
};

http.interceptors.request.use(
  async (cfg: InternalAxiosRequestConfig) => {
    const tokens = await authStorage.getTokens();
    if (!tokens?.access) return cfg;
    cfg.headers.set("Authorization", `Bearer ${tokens.access}`);
    return cfg;
  },
  (err) => Promise.reject(err),
);

const refreshAuthLogic = async (failedReq: AxiosError) => {
  const tokens = await authStorage.getTokens();
  if (!tokens?.refresh) {
    logoutEmitter?.emit();
    return Promise.reject(failedReq);
  }

  try {
    const { data } = await axios.post<TokenPair>(
      `${BASE_URL}/auth/refresh`,
      { refresh: tokens.refresh },
      { skipAuthRefresh: true },
    );
    await authStorage.setTokens(data);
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
