import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '../services/authService.js';
import {
  clearAccessToken,
  setAuthInvalidatedHandler,
} from '../services/apiClient.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('hydrating'); // 'hydrating' | 'authenticated' | 'unauthenticated'
  const [user, setUser] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [credits, setCredits] = useState(null);
  const [authError, setAuthError] = useState(null);

  const clearLocalSession = useCallback(() => {
    clearAccessToken();
    authService.setSessionHint(false);
    setUser(null);
    setSubscription(null);
    setCredits(null);
    setStatus('unauthenticated');
  }, []);

  const hydrateSession = useCallback(async () => {
    try {
      await authService.ensureCsrf();
      if (!authService.hasSessionHint()) {
        clearLocalSession();
        return;
      }
      await authService.refreshSession();
      const me = await authService.getMe();
      setUser(me.user);
      setSubscription(me.subscription);
      setCredits(me.credits);
      setStatus('authenticated');
      setAuthError(null);
    } catch {
      clearLocalSession();
    }
  }, [clearLocalSession]);

  useEffect(() => {
    setAuthInvalidatedHandler(clearLocalSession);
    hydrateSession();
    return () => setAuthInvalidatedHandler(null);
  }, [clearLocalSession, hydrateSession]);

  const signInWithGoogleCode = useCallback(async (code, redirectUri) => {
    setAuthError(null);
    try {
      await authService.loginWithGoogle(code, redirectUri);
      const me = await authService.getMe();
      setUser(me.user);
      setSubscription(me.subscription);
      setCredits(me.credits);
      setStatus('authenticated');
      return me;
    } catch (error) {
      setAuthError({
        code: error.code || 'ERR_OAUTH_SESSION_EXPIRED',
        message: error.message || 'Sign-in could not complete.',
      });
      throw error;
    }
  }, []);

  const refreshMe = useCallback(async () => {
    const me = await authService.getMe();
    setUser(me.user);
    setSubscription(me.subscription);
    setCredits(me.credits);
    return me;
  }, []);

  const updateCredits = useCallback((nextCredits) => {
    setCredits((prev) => ({ ...(prev || {}), ...(nextCredits || {}) }));
  }, []);

  const updateUser = useCallback((nextUser) => {
    setUser((prev) => ({ ...(prev || {}), ...(nextUser || {}) }));
  }, []);

  const updateSubscription = useCallback((nextSubscription) => {
    setSubscription((prev) => ({ ...(prev || {}), ...(nextSubscription || {}) }));
  }, []);

  const logout = useCallback(
    async ({ allDevices = false } = {}) => {
      try {
        await authService.logout({ allDevices });
      } finally {
        clearLocalSession();
      }
    },
    [clearLocalSession]
  );

  return (
    <AuthContext.Provider
      value={{
        status,
        isAuthenticated: status === 'authenticated',
        user,
        subscription,
        credits,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogleCode,
        refreshMe,
        updateCredits,
        updateUser,
        updateSubscription,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
