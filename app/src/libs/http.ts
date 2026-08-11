import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import createAuthRefreshInterceptor from "axios-auth-refresh";
import { jwtDecode } from "jwt-decode";
import { BASE_URL } from "@/utils/cfg";
import { TokenPair } from "@/types/auth";
import { logoutEmitter } from "@/utils/logout";
import { paywallEmitter } from "@/utils/paywall";
import { authStorage } from "./storage";

const http = axios.create({
  baseURL: BASE_URL,
  timeout: 15_000,
});

const REFRESH_WINDOW = 5 * 60 * 1000;

export const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const tokens = await authStorage.getTokens();
  if (!tokens?.refresh || !tokens?.access) {
    logoutEmitter?.emit();
    return {};
  }

  let expMs: number;
  try {
    expMs = (jwtDecode<{ exp?: number }>(tokens.access).exp ?? 0) * 1000;
  } catch {
    // corrupt/malformed access token — can't read exp; force a refresh attempt below
    expMs = 0;
  }
  if (expMs - Date.now() > REFRESH_WINDOW) {
    return { Authorization: `Bearer ${tokens.access}` };
  }

  try {
    const { data } = await axios.post<TokenPair>(
      `${BASE_URL}/auth/refresh`,
      { refresh: tokens.refresh },
      { skipAuthRefresh: true },
    );
    await authStorage.setTokens(data);
    return { Authorization: `Bearer ${data.access}` };
  } catch {
    // refresh failed but the token is still valid. keep the live token; don't log out on a blip
    if (expMs - Date.now() <= 0) logoutEmitter?.emit();
    return expMs - Date.now() > 0 ? { Authorization: `Bearer ${tokens.access}` } : {};
  }
};

http.interceptors.request.use(
  async (cfg: InternalAxiosRequestConfig) => {
    if (cfg.skipAuthRefresh) return cfg;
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
    if (status === 400 || status === 401 || status === 403) logoutEmitter?.emit();
    return Promise.reject(failedReq);
  }
};

createAuthRefreshInterceptor(http, refreshAuthLogic, {
  shouldRefresh: (err) => {
    if (err.response?.status !== 401 && err.response?.status !== 403) return false;
    const header = err.response.headers["www-authenticate"] ?? "";
    return header.includes("invalid_token") || header.includes("insufficient_scope");
  },
  deduplicateRefresh: true,
});

http.interceptors.response.use(
  (res) => res,
  (err: AxiosError<{ title?: string; description?: string }>) => {
    if (err.response?.status === 402) {
      paywallEmitter.emit(err.response.data ?? {});
    }
    return Promise.reject(err);
  },
);

export default http;
