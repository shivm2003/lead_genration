import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { api } from './api';

const TOKEN_KEY = 'ls_mobile_token';
const USER_KEY = 'ls_mobile_user';

const DEFAULT_DEMO_USER = {
  fullName: 'Shivam Mishra',
  email: 'shivam.mishra@example.com',
  phone: '+91 98765 43210',
  verified: true,
  notificationsEnabled: true,
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const storedToken = await SecureStore.getItemAsync(TOKEN_KEY);
        const storedUser = await SecureStore.getItemAsync(USER_KEY);
        if (active && storedToken) {
          setToken(storedToken);
          setUser(storedUser ? JSON.parse(storedUser) : DEFAULT_DEMO_USER);
        }
      } catch {
        // Ignore storage errors and show Login
      } finally {
        if (active) setHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const persistSession = useCallback(async (newToken, newUser) => {
    setToken(newToken);
    setUser(newUser);
    try {
      await SecureStore.setItemAsync(TOKEN_KEY, newToken);
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(newUser));
    } catch {
      // ignore
    }
  }, []);

  const login = useCallback(async ({ phone, password }) => {
    try {
      const res = await api.login({ phone, password });
      await persistSession(res.token, res.user);
      return { ok: true, mode: 'live' };
    } catch (err) {
      // Allow UI preview when mobile auth route isn't deployed yet on live Render
      if (err.status === 404 || /Network request failed/i.test(err.message)) {
        await persistSession('preview-token', {
          ...DEFAULT_DEMO_USER,
          phone: `+91 ${phone}`,
        });
        return { ok: true, mode: 'preview' };
      }
      throw err;
    }
  }, [persistSession]);

  const register = useCallback(async (payload) => {
    try {
      const res = await api.register(payload);
      await persistSession(res.token, res.user);
      return { ok: true, mode: 'live' };
    } catch (err) {
      if (err.status === 404 || /Network request failed/i.test(err.message)) {
        await persistSession('preview-token', {
          fullName: payload.fullName,
          email: payload.email,
          phone: `+91 ${payload.phone}`,
          verified: true,
          notificationsEnabled: true,
        });
        return { ok: true, mode: 'preview' };
      }
      throw err;
    }
  }, [persistSession]);

  const updateUser = useCallback(async (patch) => {
    const next = { ...(user || DEFAULT_DEMO_USER), ...patch };
    setUser(next);
    try {
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(next));
      if (token && token !== 'preview-token') {
        await api.updateMe(token, patch);
      }
    } catch {
      // keep local update
    }
  }, [user, token]);

  const logout = useCallback(async () => {
    setToken(null);
    setUser(null);
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      await SecureStore.deleteItemAsync(USER_KEY);
    } catch {
      // ignore
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user: user || DEFAULT_DEMO_USER,
        isAuthenticated: Boolean(token),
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

