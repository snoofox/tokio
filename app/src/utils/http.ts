import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { jwtDecode } from 'jwt-decode';
import { BASE_URL } from './cfg';
import { TokenPair, JwtPayload } from '@/types/auth';

const http = axios.create({
    baseURL: BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

let isRefreshing = false;
let failedQueue: Array<{
    resolve: (token: string) => void;
    reject: (error: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
    failedQueue.forEach(({ resolve, reject }) => {
        error ? reject(error) : resolve(token!);
    });
    failedQueue = [];
};

const getStoredTokens = async (): Promise<TokenPair | null> => {
    try {
        const stored = await AsyncStorage.getItem('token');
        return stored ? JSON.parse(stored) : null;
    } catch {
        return null;
    }
};

const saveTokens = async (tokens: TokenPair): Promise<void> => {
    await AsyncStorage.setItem('token', JSON.stringify(tokens));
};



const isTokenExpired = (token: string, bufferSeconds = 10): boolean => {
    try {
        const decoded = jwtDecode<JwtPayload>(token);
        const now = Date.now() / 1000;
        return decoded.exp <= now + bufferSeconds;
    } catch {
        return true;
    }
};

interface LogoutEmitter {
    emit(): void;
}

let logoutEmitter: LogoutEmitter | null = null;

export const setLogoutEmitter = (emitter: LogoutEmitter) => {
    logoutEmitter = emitter;
};

const refreshTokens = async (): Promise<string | null> => {
    const tokens = await getStoredTokens();
    if (!tokens) {
        return null;
    }

    if (isTokenExpired(tokens.refresh, 0)) {
        logoutEmitter?.emit();
        return null;
    }

    try {
        const response = await axios.post(`${BASE_URL}/auth/refresh`, {
            refresh: tokens.refresh,
        });
        const newTokens: TokenPair = response.data;
        await saveTokens(newTokens);
        return newTokens.access;
    } catch {
        logoutEmitter?.emit();
        return null;
    }
};

http.interceptors.request.use(
    async (config: InternalAxiosRequestConfig) => {
        const tokens = await getStoredTokens();
        if (tokens && !isTokenExpired(tokens.access)) {
            config.headers.Authorization = `Bearer ${tokens.access}`;
        }

        if (config.data instanceof FormData) {
            delete config.headers['Content-Type'];
        }

        return config;
    },
    (error) => Promise.reject(error)
);

http.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
        const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

        if (error.response?.status === 401 && !originalRequest._retry) {
            if (isRefreshing) {
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                }).then((token) => {
                    originalRequest.headers.Authorization = `Bearer ${token}`;
                    return http(originalRequest);
                }).catch((err) => {
                    return Promise.reject(err);
                });
            }

            originalRequest._retry = true;
            isRefreshing = true;

            const newAccessToken = await refreshTokens();
            isRefreshing = false;

            if (newAccessToken) {
                processQueue(null, newAccessToken);
                originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
                return http(originalRequest);
            } else {
                processQueue(error, null);
                return Promise.reject(error);
            }
        }

        return Promise.reject(error);
    }
);

export default http;
