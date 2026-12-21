import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { fetchCurrentUser, loginRequest, registerRequest } from '../services/authService';
import { TOKEN_KEY } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On first load, restore the session if a token exists.
  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }
    fetchCurrentUser()
      .then(setUser)
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false));
  }, []);

  const applyAuth = useCallback(({ accessToken, user: authUser }) => {
    localStorage.setItem(TOKEN_KEY, accessToken);
    setUser(authUser);
    return authUser;
  }, []);

  const login = useCallback(
    async (credentials) => applyAuth(await loginRequest(credentials)),
    [applyAuth],
  );

  const register = useCallback(
    async (details) => applyAuth(await registerRequest(details)),
    [applyAuth],
  );

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  // Re-read /auth/me (e.g. after claiming admin or a role change) so the
  // role shown across the app is always the server's current one.
  const refreshUser = useCallback(async () => {
    const fresh = await fetchCurrentUser();
    setUser(fresh);
    return fresh;
  }, []);

  const value = useMemo(() => {
    const role = String(user?.role || '').toLowerCase() || null;
    return {
      user,
      loading,
      login,
      register,
      logout,
      refreshUser,
      role,
      isAdmin: role === 'admin',
      // Admins and analysts may create/change data; viewers are read-only.
      canEdit: role === 'admin' || role === 'analyst',
      isViewer: role === 'viewer',
    };
  }, [user, loading, login, register, logout, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.');
  return context;
}
