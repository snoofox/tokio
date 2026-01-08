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

describe('AuthProvider Edge Cases', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockAsyncStorage.getItem.mockResolvedValue(null);
    });

    describe('Initial Auth State Loading', () => {
        it('should handle corrupted token in AsyncStorage', async () => {
            mockAsyncStorage.getItem.mockResolvedValueOnce('invalid-json');

            render(
                <AuthProvider>
                    <TestComponent />
                </AuthProvider>
            );

            await waitFor(() => {
                expect(mockAsyncStorage.getItem).toHaveBeenCalledWith('token');
            });
        });

        it('should handle AsyncStorage throwing error', async () => {
            mockAsyncStorage.getItem.mockRejectedValueOnce(new Error('Storage error'));

            render(
                <AuthProvider>
                    <TestComponent />
                </AuthProvider>
            );

            await waitFor(() => {
                expect(mockAsyncStorage.getItem).toHaveBeenCalled();
            });
        });

        it('should handle empty AsyncStorage', async () => {
            mockAsyncStorage.getItem.mockResolvedValueOnce(null);

            render(
                <AuthProvider>
                    <TestComponent />
                </AuthProvider>
            );

            await waitFor(() => {
                expect(mockAsyncStorage.getItem).toHaveBeenCalled();
            });
        });
    });

    describe('Login Edge Cases', () => {
        it('should handle network timeout during login', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            mockHttp.post.mockRejectedValueOnce(new Error('Network timeout'));

            const result = await authRef!.login({
                email: 'test@test.com',
                password: 'password'
            });

            expect(result).toEqual({
                ok: false,
                error: 'Network timeout'
            });
        });

        it('should handle server returning 500 error', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            mockHttp.post.mockRejectedValueOnce({
                response: { status: 500, data: { error: 'Internal server error' } }
            });

            const result = await authRef!.login({
                email: 'test@test.com',
                password: 'password'
            });

            expect(result).toEqual({
                ok: false,
                error: 'Internal server error'
            });
        });

        it('should handle invalid credentials error', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            mockHttp.post.mockRejectedValueOnce({
                response: { status: 401, data: { error: 'Invalid credentials' } }
            });

            const result = await authRef!.login({
                email: 'wrong@test.com',
                password: 'wrongpassword'
            });

            expect(result.ok).toBe(false);
            expect(result.error).toBe('Invalid credentials');
        });

        it('should handle empty email/password', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            mockHttp.post.mockRejectedValueOnce({
                response: { data: { error: 'Email and password required' } }
            });

            const result = await authRef!.login({ email: '', password: '' });

            expect(result.ok).toBe(false);
        });
    });

    describe('Register Edge Cases', () => {
        it('should handle registration with minimal data', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            const validTokens = {
                access: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MSwibmFtZSI6IlRlc3QiLCJlbWFpbCI6InRlc3RAdGVzdC5jb20iLCJwaWMiOiIiLCJhZ2UiOjI1LCJnZW5kZXIiOiJtYWxlIiwicHJlZiI6e319.test',
                refresh: 'refresh_token'
            };
            mockHttp.post.mockResolvedValueOnce({ data: validTokens });

            const result = await authRef!.register({
                name: 'Test User',
                email: 'test@test.com',
                password: 'password'
            });

            expect(mockHttp.post).toHaveBeenCalledWith('/auth/register', {
                name: 'Test User',
                email: 'test@test.com',
                password: 'password'
            });
            expect(result.ok).toBe(true);
        });

        it('should handle duplicate email error', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            mockHttp.post.mockRejectedValueOnce({
                response: { data: { error: 'Email already exists' } }
            });

            const result = await authRef!.register({
                name: 'Test User',
                email: 'existing@test.com',
                password: 'password'
            });

            expect(result).toEqual({
                ok: false,
                error: 'Email already exists'
            });
        });

        it('should handle weak password error', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            mockHttp.post.mockRejectedValueOnce({
                response: { data: { error: 'Password too weak' } }
            });

            const result = await authRef!.register({
                name: 'Test',
                email: 'test@test.com',
                password: '123'
            });

            expect(result.ok).toBe(false);
            expect(result.error).toBe('Password too weak');
        });
    });

    describe('Logout Event Handling', () => {
        it('should handle logout event emission', async () => {
            render(
                <AuthProvider>
                    <TestComponent />
                </AuthProvider>
            );

            await act(async () => {
                logoutEmitter.emit();
            });

            await waitFor(() => {
                expect(mockAsyncStorage.removeItem).toHaveBeenCalledWith('token');
                expect(mockRouter.replace).toHaveBeenCalledWith('/login');
            });
        });
    });

    describe('Manual Logout', () => {
        it('should handle manual logout', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            await act(async () => {
                await authRef!.handleLogout();
            });

            expect(mockAsyncStorage.removeItem).toHaveBeenCalledWith('token');
            expect(mockRouter.replace).toHaveBeenCalledWith('/login');
        });
    });
});

describe('AuthProvider Additional Edge Cases', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockAsyncStorage.getItem.mockResolvedValue(null);
    });

    describe('Token Validation Edge Cases', () => {
        it('should handle expired JWT token on init', async () => {
            const expiredToken = {
                access: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MSwiZXhwIjoxNjAwMDAwMDAwfQ.invalid',
                refresh: 'refresh_token'
            };
            mockAsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify(expiredToken));

            render(
                <AuthProvider>
                    <TestComponent />
                </AuthProvider>
            );

            await waitFor(() => {
                expect(mockAsyncStorage.getItem).toHaveBeenCalled();
            });
        });

        it('should handle malformed JWT payload', async () => {
            const malformedToken = {
                access: 'not.a.valid.jwt',
                refresh: 'refresh_token'
            };
            mockAsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify(malformedToken));

            render(
                <AuthProvider>
                    <TestComponent />
                </AuthProvider>
            );

            await waitFor(() => {
                expect(mockAsyncStorage.getItem).toHaveBeenCalled();
            });
        });
    });

    describe('Concurrent Request Edge Cases', () => {
        it('should handle multiple login attempts', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            mockHttp.post.mockRejectedValue({ response: { data: { error: 'Rate limited' } } });

            const results = await Promise.all([
                authRef!.login({ email: 'test@test.com', password: 'password' }),
                authRef!.login({ email: 'test@test.com', password: 'password' }),
            ]);

            expect(results.every(r => r.ok === false)).toBe(true);
        });
    });

    describe('Error Message Extraction', () => {
        it('should extract error from nested response', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            mockHttp.post.mockRejectedValueOnce({
                response: { data: { error: 'Custom error message' } }
            });

            const result = await authRef!.login({ email: 'test@test.com', password: 'password' });

            expect(result.error).toBe('Custom error message');
        });

        it('should fallback to error.message when no response', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            mockHttp.post.mockRejectedValueOnce(new Error('Connection refused'));

            const result = await authRef!.login({ email: 'test@test.com', password: 'password' });

            expect(result.error).toBe('Connection refused');
        });

        it('should use default message when no error info available', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            mockHttp.post.mockRejectedValueOnce({});

            const result = await authRef!.login({ email: 'test@test.com', password: 'password' });

            expect(result.error).toBe('Login failed');
        });

        it('should use default message for register when no error info', async () => {
            let authRef: ReturnType<typeof useAuth> | null = null;

            render(
                <AuthProvider>
                    <TestComponent onAuth={(auth) => { authRef = auth; }} />
                </AuthProvider>
            );

            await waitFor(() => expect(authRef).not.toBeNull());

            mockHttp.post.mockRejectedValueOnce({});

            const result = await authRef!.register({
                name: 'Test',
                email: 'test@test.com',
                password: 'password'
            });

            expect(result.error).toBe('Register failed');
        });
    });
});
