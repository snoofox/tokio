import React from 'react';
import { render, waitFor, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { AuthProvider, useAuth, logoutEmitter } from '../ctx/auth';
import http from '../utils/http';

jest.mock('../utils/http', () => ({
    __esModule: true,
    default: {
        post: jest.fn(),
        get: jest.fn(),
    },
    setLogoutEmitter: jest.fn(),
}));

const mockHttp = http as jest.Mocked<typeof http>;
const mockAsyncStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockRouter = router as jest.Mocked<typeof router>;

const TestComponent = ({ onAuth }: { onAuth?: (auth: ReturnType<typeof useAuth>) => void }) => {
    const auth = useAuth();
    React.useEffect(() => {
        onAuth?.(auth);
    }, [auth, onAuth]);
    return null;
};

const MOCK_USER = {
    ID: 1,
    Name: 'Test',
    Email: 'test@test.com',
    Pics: [],
    Age: 25,
    Gender: 'male',
    Pref: {}
};

const VALID_TOKEN_PAIR = {
    access: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1aWQiOiIxIn0.test',
    refresh: 'refresh_token',
    user: MOCK_USER
};

describe('AuthProvider', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockAsyncStorage.getItem.mockResolvedValue(null);
    });

    describe('Initialization', () => {
        it('restores user from storage when token is valid', async () => {
            mockAsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify({ access: VALID_TOKEN_PAIR.access, refresh: VALID_TOKEN_PAIR.refresh }));
            mockAsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify(MOCK_USER));

            let authRef: any;
            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => {
                expect(authRef.user).toEqual(expect.objectContaining({ Name: 'Test', ID: 1 }));
            }, { timeout: 10000 });
        });

        it('sets user to null when no token in storage', async () => {
            mockAsyncStorage.getItem.mockResolvedValueOnce(null);

            let authRef: any;
            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => {
                expect(authRef.user).toBeNull();
            });
        });

        it('handles corrupted JSON in storage', async () => {
            mockAsyncStorage.getItem.mockResolvedValueOnce('invalid-json');

            let authRef: any;
            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => {
                expect(authRef.user).toBeNull();
            });
        });

        it('handles malformed JWT in storage', async () => {
            mockAsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify({ access: 'invalid.jwt', refresh: 'ref' }));

            let authRef: any;
            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => {
                expect(authRef.user).toBeNull();
            });
        });

        it('handles AsyncStorage.getItem throwing error', async () => {
            mockAsyncStorage.getItem.mockRejectedValueOnce(new Error('Storage failure'));

            let authRef: any;
            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => {
                expect(authRef.user).toBeNull();
            });
        });
    });

    describe('Login', () => {
        it('successfully logs in and saves token', async () => {
            mockHttp.post.mockResolvedValueOnce({ data: VALID_TOKEN_PAIR });
            
            let authRef: any;
            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).toBeDefined());

            let result: any;
            await act(async () => {
                result = await authRef.login({ email: 'test@test.com', password: 'password' });
            });

            expect(result.ok).toBe(true);
            expect(mockAsyncStorage.setItem).toHaveBeenCalledWith('token', JSON.stringify({ access: VALID_TOKEN_PAIR.access, refresh: VALID_TOKEN_PAIR.refresh }));
            expect(authRef.user).toEqual(expect.objectContaining({ Name: 'Test' }));
        });

        it('returns error on login failure', async () => {
            mockHttp.post.mockRejectedValueOnce({
                response: { data: { error: 'Invalid credentials' } }
            });

            let authRef: any;
            render(<AuthProvider><TestComponent onAuth={(a) => authRef = a} /></AuthProvider>);
            await waitFor(() => expect(authRef).toBeDefined());

            const result = await authRef.login({ email: 'a', password: 'b' });
            expect(result).toEqual({ ok: false, error: 'Invalid credentials' });
        });

        it('handles network error (no response)', async () => {
            mockHttp.post.mockRejectedValueOnce(new Error('Network Error'));

            let authRef: any;
            render(<AuthProvider><TestComponent onAuth={(a) => authRef = a} /></AuthProvider>);
            await waitFor(() => expect(authRef).toBeDefined());

            const result = await authRef.login({ email: 'a', password: 'b' });
            expect(result).toEqual({ ok: false, error: 'Network Error' });
        });
    });

    describe('Logout', () => {
        it('clears state and storage on manual logout', async () => {
            mockAsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify(VALID_TOKEN_PAIR));
            
            let authRef: any;
            render(<AuthProvider><TestComponent onAuth={(a) => authRef = a} /></AuthProvider>);
            await waitFor(() => expect(authRef.user).not.toBeNull());

            await act(async () => {
                await authRef.handleLogout();
            });

            expect(authRef.user).toBeNull();
            expect(mockAsyncStorage.removeItem).toHaveBeenCalledWith('token');
            expect(mockRouter.replace).toHaveBeenCalledWith('/login');
        });

        it('logs out automatically on logout event', async () => {
            mockAsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify(VALID_TOKEN_PAIR));
            
            let authRef: any;
            render(<AuthProvider><TestComponent onAuth={(a) => authRef = a} /></AuthProvider>);
            await waitFor(() => expect(authRef.user).not.toBeNull());

            await act(async () => {
                logoutEmitter.emit();
            });

            await waitFor(() => {
                expect(authRef.user).toBeNull();
                expect(mockRouter.replace).toHaveBeenCalledWith('/login');
            });
        });
    });
});