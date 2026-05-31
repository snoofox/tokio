import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import createAuthRefreshInterceptor from "axios-auth-refresh";
import { jwtDecode } from "jwt-decode";
import { authStorage } from "./storage";
import { logoutEmitter } from "@/utils/logout";

const BASE_URL = import.meta.env.VITE_API_URL || "";

const http = axios.create({
  baseURL: BASE_URL,
  timeout: 15_000,
});

interface TokenPair {
  access: string;
  refresh: string;
}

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
    logoutEmitter.emit();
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
    if (status === 400 || status === 401 || status === 500)
      logoutEmitter.emit();
    return Promise.reject(failedReq);
  }
};

createAuthRefreshInterceptor(http, refreshAuthLogic, {
  shouldRefresh: (err) => {
    if (err.response?.status !== 401) return false;
    return true;
  },
  deduplicateRefresh: true,
});

export default http;
