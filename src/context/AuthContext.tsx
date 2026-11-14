import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService, type UserSession } from '../services/auth';
import { getProfile } from '../services/profile';

export interface UserProfile extends UserSession {
  condition?: string;
  allergies?: string[];
}

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<UserProfile>;
  signUp: (email: string, password: string, name: string, rememberMe?: boolean) => Promise<UserProfile>;
  logout: () => void;
  refreshUser: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function enrichSessionWithProfile(session: UserSession | null): UserProfile | null {
  if (!session) return null;
  const profile = getProfile(session.id);
  const condition = profile?.conditions?.length
    ? profile.conditions.join(', ')
    : session.condition;

  return {
    ...session,
    condition,
    allergies: profile?.allergies,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    const session = authService.getSession();
    return enrichSessionWithProfile(session);
  });

  const refreshUser = useCallback(() => {
    const session = authService.getSession();
    setUser(enrichSessionWithProfile(session));
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (
    email: string,
    password: string,
    rememberMe = true
  ): Promise<UserProfile> => {
    const session = await authService.logIn(email, password, rememberMe);
    const enriched = enrichSessionWithProfile(session)!;
    setUser(enriched);
    return enriched;
  };

  const signUp = async (
    email: string,
    password: string,
    name: string,
    rememberMe = true
  ): Promise<UserProfile> => {
    const session = await authService.signUp(email, password, name, rememberMe);
    const enriched = enrichSessionWithProfile(session)!;
    setUser(enriched);
    return enriched;
  };

  const logout = () => {
    authService.logOut();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        login,
        signUp,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
