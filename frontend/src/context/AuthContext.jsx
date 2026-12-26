import { createContext, useContext, useEffect, useState } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('joydeal_token');
    if (!token) {
      setLoading(false);
      return;
    }
    authService
      .getMe()
      .then((u) => setUser(u))
      .catch(() => {
        localStorage.removeItem('joydeal_token');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (credentials) => {
    const { user: loggedInUser, token } = await authService.login(credentials);
    localStorage.setItem('joydeal_token', token);
    setUser(loggedInUser);
    return loggedInUser;
  };

  const register = async (payload) => {
    const { user: createdUser, token } = await authService.register(payload);
    localStorage.setItem('joydeal_token', token);
    setUser(createdUser);
    return createdUser;
  };

  const updateUserState = (nextUser) => {
    setUser((prev) => (nextUser ? { ...(prev || {}), ...nextUser } : null));
  };

  const logout = () => {
    localStorage.removeItem('joydeal_token');
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith('joydeal_checkout_idem_')) {
          sessionStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access restrictions
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        updateUserState,
        isAdmin: user?.role === 'ADMIN',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
