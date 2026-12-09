import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getAccessToken } from '../services/apiClient';
import { authService, getStoredUser, type AuthUserProfile } from '../services/authService';

interface AuthContextValue {
  user: AuthUserProfile | null;
  isLoading: boolean;
  setUser: (user: AuthUserProfile | null) => void;
  refreshUser: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserProfile | null>(() => getStoredUser());
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getAccessToken()) && !getStoredUser());

  const refreshUser = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const profile = await authService.me();
      setUser(profile);
    } catch {
      // 401 is handled by apiClient interceptor (clears token & redirects).
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(() => {
    authService.logout();
    setUser(null);
    window.location.assign('/login');
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, setUser, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
