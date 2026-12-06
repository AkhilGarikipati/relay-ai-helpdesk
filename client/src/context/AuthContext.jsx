
import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import api, { getToken, setToken } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore the authenticated user after a page refresh.
  useEffect(() => {
    let active = true;

    const handleUnauthorized = () => {
      setUser(null);
      setLoading(false);
    };

    window.addEventListener(
      'relay:unauthorized',
      handleUnauthorized
    );

    async function restoreSession() {
      localStorage.removeItem('relay.mockUser');

      if (!getToken()) {
        if (active) setLoading(false);
        return;
      }

      try {
        const { data } = await api.get('/auth/me');

        if (active && getToken()) {
          setUser(data);
        }
      } catch {
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    restoreSession();

    return () => {
      active = false;
      window.removeEventListener(
        'relay:unauthorized',
        handleUnauthorized
      );
    };
  }, []);

  // Sign in using the real backend.
  async function signIn(email, password) {
    const { data } = await api.post('/auth/login', {
      email,
      password,
    });

    setToken(data.token);
    setUser(data.user);

    return data.user;
  }

  // Create a customer account.
  async function register(name, email, password) {
    const { data } = await api.post('/auth/register', {
      name,
      email,
      password,
    });

    setToken(data.token);
    setUser(data.user);

    return data.user;
  }

  // Clear the local session.
  function signOut() {
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signIn,
        register,
        signOut,
        isMockAuth: false,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}
