import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchCurrentUser, loginRequest, registerRequest } from '../services/authService';

const AuthContext = createContext(null);
const TOKEN_KEY = 'synapse_token';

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

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.');
  return context;
}
