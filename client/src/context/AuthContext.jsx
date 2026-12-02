// Who is signed in, available anywhere via useAuth().
//
//   const { user, signOut } = useAuth();
//   user -> { id, name, role } or null
//
// TEMPORARY MOCK (owner: Ziang, replace on feature/user-authentication):
// signInAs(role) fakes a login as one of the seeded demo users so everyone can
// build their pages today. Ziang swaps the inside of this file for real login,
// registration and Google sign-in, keeping `user` and `signOut` the same shape.
import { createContext, useContext, useMemo, useState } from 'react';
import { MOCK_USERS } from '../constants';

const STORAGE_KEY = 'relay.mockUser';
const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);

  const value = useMemo(
    () => ({
      user,
      isMockAuth: true,
      signInAs(role) {
        const mockUser = MOCK_USERS[role];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(mockUser));
        setUser(mockUser);
      },
      signOut() {
        localStorage.removeItem(STORAGE_KEY);
        setUser(null);
      },
    }),
    [user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
