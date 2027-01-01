import { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if user is logged in on mount
    const checkAuth = async () => {
      try {
        const storedUser = authService.getStoredUser();
        if (storedUser && authService.isAuthenticated()) {
          // Verify token is still valid by fetching user data
          try {
            const result = await authService.getMe();
            if (result.success) {
              setUser(result.data);
            } else {
              // Token invalid, clear storage
              authService.logout();
            }
          } catch (error) {
            // Token invalid, clear storage
            authService.logout();
          }
        }
      } catch (error) {
        console.error('Auth check error:', error);
        authService.logout();
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);
  useEffect(() => {
    const sync = event => {
      if (event.key === 'token' || event.key === null) window.location.reload();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const updateUser = (updatedUser) => {
    setUser(updatedUser);
    localStorage.setItem('user', JSON.stringify(updatedUser));
  };

  const login = async (email, password) => {
    const result = await authService.login(email, password);
    if (result.success) {
      setUser(result.data);
    }
    return result;
  };

  useEffect(() => {
    if (!user) return;
    const verify = () => authService.getMe().catch(() => {});
    const timer = setInterval(verify, 30000);
    window.addEventListener('focus', verify);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', verify);
    };
  }, [user]);

  const logout = () => {
    authService.logout();
    setUser(null);
  };

  const value = {
    user,
    updateUser,
    login,
    canManage: ['manager', 'admin'].includes(user?.role),
    logout,
    isAuthenticated: !!user,
    isDemo: user?.isDemo === true,
    isAdmin: user?.role === 'admin',
    loading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
