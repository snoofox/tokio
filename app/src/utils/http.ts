import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import createAuthRefreshInterceptor from "axios-auth-refresh";
import { BASE_URL } from "./cfg";
import { TokenPair } from "@/types/auth";
import { logoutEmitter } from "@/ctx/auth";
import { authStorage } from "./storage";

const http = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

export const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const tokens = await authStorage.getTokens();
  if (!tokens?.access) return {};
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
  const tokens = await authStorage.getTokens();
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
