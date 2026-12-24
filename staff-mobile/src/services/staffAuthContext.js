import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { staffApi } from './staffApi';

const TOKEN_KEY = 'ls_staff_token';
const REFRESH_KEY = 'ls_staff_refresh';
const USER_KEY = 'ls_staff_user';

const StaffAuthContext = createContext(null);

export function StaffAuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [refreshToken, setRefreshToken] = useState(null);
  const [user, setUser] = useState(null);
  const [hydrated, setHydrated] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [currentScreen, setCurrentScreen] = useState('Dashboard');
  const currentScreenRef = useRef('Dashboard');

  const clearSession = useCallback(async () => {
    setToken(null);
    setRefreshToken(null);
    setUser(null);
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {}),
      SecureStore.deleteItemAsync(REFRESH_KEY).catch(() => {}),
      SecureStore.deleteItemAsync(USER_KEY).catch(() => {}),
    ]);
  }, []);

  const persistSession = useCallback(async (newToken, newRefresh, newUser) => {
    setToken(newToken);
    setUser(newUser);
    const ops = [
      SecureStore.setItemAsync(TOKEN_KEY, newToken),
      SecureStore.setItemAsync(USER_KEY, JSON.stringify(newUser)),
    ];
    if (newRefresh) {
      setRefreshToken(newRefresh);
      ops.push(SecureStore.setItemAsync(REFRESH_KEY, newRefresh));
    }
    await Promise.all(ops);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [stTok, stRef, stUser] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_KEY),
          SecureStore.getItemAsync(REFRESH_KEY),
          SecureStore.getItemAsync(USER_KEY),
        ]);
        if (!stTok) return;
        if (active) {
          setToken(stTok);
          if (stRef) setRefreshToken(stRef);
          if (stUser) setUser(JSON.parse(stUser));
        }
        try {
          const me = await staffApi.me(stTok);
          if (active && me?.user) {
            setUser(me.user);
            await SecureStore.setItemAsync(USER_KEY, JSON.stringify(me.user));
          }
        } catch (err) {
          if (err.status === 401 && stRef) {
            try {
              const refRes = await staffApi.refresh(stRef);
              if (active && refRes?.token) {
                await persistSession(refRes.token, stRef, refRes.user);
                return;
              }
            } catch {
              // fall through to clear
            }
          }
          if ((err.status === 401 || err.status === 403) && active) {
            await clearSession();
          }
        }
      } catch {
        if (active) await clearSession();
      } finally {
        if (active) setHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [clearSession, persistSession]);

  // Foreground 30-second heartbeat + AppState foreground/background logging
  useEffect(() => {
    if (!token || !user) return undefined;
    let appState = AppState.currentState;

    const sendHeartbeat = () => {
      if (AppState.currentState !== 'active') return;
      staffApi
        .heartbeat(token, currentScreenRef.current)
        .then(() => setIsOffline(false))
        .catch((err) => {
          if (err.status === 401 || err.status === 403) {
            clearSession();
          } else {
            setIsOffline(true);
          }
        });
    };

    sendHeartbeat();
    const timer = setInterval(sendHeartbeat, 30000);

    const sub = AppState.addEventListener('change', (nextState) => {
      if (appState !== 'active' && nextState === 'active') {
        staffApi.logEvent(token, 'APP_FOREGROUND', currentScreenRef.current).catch(() => {});
        sendHeartbeat();
      } else if (appState === 'active' && (nextState === 'background' || nextState === 'inactive')) {
        staffApi.logEvent(token, 'APP_BACKGROUND', currentScreenRef.current).catch(() => {});
      }
      appState = nextState;
    });

    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [token, user, clearSession]);

  const trackScreen = useCallback((screenName) => {
    if (!screenName || screenName === currentScreenRef.current) return;
    currentScreenRef.current = screenName;
    setCurrentScreen(screenName);
    if (token) {
      staffApi.logEvent(token, 'SCREEN_VIEW', screenName).catch(() => {});
    }
  }, [token]);

  const login = useCallback(async ({ phone, password }) => {
    const res = await staffApi.login({ phone, password });
    await persistSession(res.token, res.refreshToken, res.user);
    return res;
  }, [persistSession]);

  const logout = useCallback(async () => {
    if (token) {
      await staffApi.logout(token).catch(() => {});
    }
    await clearSession();
  }, [token, clearSession]);

  const refreshProfile = useCallback(async () => {
    if (!token) return;
    const me = await staffApi.me(token);
    if (me?.user) {
      setUser(me.user);
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(me.user));
    }
  }, [token]);

  return (
    <StaffAuthContext.Provider
      value={{
        token,
        refreshToken,
        user,
        staffRole: user?.staffRole || null,
        isSuperAdmin: user?.staffRole === 'SUPER_ADMIN',
        isAuthenticated: Boolean(token && user && user.staffRole),
        hydrated,
        isOffline,
        currentScreen,
        trackScreen,
        login,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </StaffAuthContext.Provider>
  );
}

export function useStaffAuth() {
  return useContext(StaffAuthContext);
}

