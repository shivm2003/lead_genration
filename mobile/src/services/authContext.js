import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { api } from './api';

const TOKEN_KEY = 'ls_mobile_token';
const USER_KEY = 'ls_mobile_user';
const LEGACY_APPS_KEY = 'ls_mobile_apps_v1';
const LEGACY_REFS_KEY = 'ls_mobile_refs_v1';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [hydrated, setHydrated] = useState(false);

  const clearStorage = useCallback(async () => {
    setToken(null);
    setUser(null);
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {}),
      SecureStore.deleteItemAsync(USER_KEY).catch(() => {}),
      SecureStore.deleteItemAsync(LEGACY_APPS_KEY).catch(() => {}),
      SecureStore.deleteItemAsync(LEGACY_REFS_KEY).catch(() => {}),
    ]);
  }, []);

  const persistSession = useCallback(async (newToken, newUser) => {
    setToken(newToken);
    setUser(newUser);
    await Promise.all([
      SecureStore.setItemAsync(TOKEN_KEY, newToken),
      SecureStore.setItemAsync(USER_KEY, JSON.stringify(newUser)),
    ]);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        // Purge any legacy mock-cache keys from earlier builds
        await Promise.all([
          SecureStore.deleteItemAsync(LEGACY_APPS_KEY).catch(() => {}),
          SecureStore.deleteItemAsync(LEGACY_REFS_KEY).catch(() => {}),
        ]);

        const storedToken = await SecureStore.getItemAsync(TOKEN_KEY);
        const storedUser = await SecureStore.getItemAsync(USER_KEY);

        // Drop any stale preview-token from earlier UI-only builds
        if (!storedToken || storedToken === 'preview-token') {
          await clearStorage();
          return;
        }

        if (active) {
          setToken(storedToken);
          if (storedUser) {
            setUser(JSON.parse(storedUser));
          }
        }

        // Verify token live against backend
        try {
          const res = await api.getMe(storedToken);
          if (active && res?.user) {
            setUser(res.user);
            await SecureStore.setItemAsync(USER_KEY, JSON.stringify(res.user));
          }
        } catch (err) {
          if (err.status === 401 && active) {
            await clearStorage();
          }
        }
      } catch {
        if (active) await clearStorage();
      } finally {
        if (active) setHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [clearStorage]);

  const login = useCallback(async ({ phone, password }) => {
    const res = await api.login({ phone, password });
    await persistSession(res.token, res.user);
    return res;
  }, [persistSession]);

  const register = useCallback(async (payload) => {
    const res = await api.register(payload);
    await persistSession(res.token, res.user);
    return res;
  }, [persistSession]);

  const updateUser = useCallback(async (patch) => {
    if (!token) throw new Error('Please sign in again.');
    const res = await api.updateMe(token, patch);
    if (res?.user) {
      const nextToken = res.token || token;
      await persistSession(nextToken, res.user);
    }
    return res;
  }, [token, persistSession]);

  const logout = useCallback(async () => {
    await clearStorage();
  }, [clearStorage]);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(token && user),
        hydrated,
        login,
        register,
        updateUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
