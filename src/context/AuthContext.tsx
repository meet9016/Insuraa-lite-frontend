'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import api from '../lib/api';
import { User } from '../types';
import { LoginFormData, RegisterFormData } from '../lib/validation';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (data: LoginFormData) => Promise<void>;
  register: (data: RegisterFormData) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const initAuth = async () => {
      try {
        const storedToken = localStorage.getItem('insuraa_token');
        const storedUser = localStorage.getItem('insuraa_user');

        if (storedToken && storedUser) {
          setUser(JSON.parse(storedUser));
          // Verify with backend
          try {
            const res = await api.get('/v1/auth/me');
            if (res.data.success && res.data.data?.user) {
              setUser(res.data.data.user);
              localStorage.setItem('insuraa_user', JSON.stringify(res.data.data.user));
            }
          } catch {
            // Token might be expired
            localStorage.removeItem('insuraa_token');
            localStorage.removeItem('insuraa_user');
            setUser(null);
          }
        }
      } catch (err) {
        console.error('Failed to restore auth session:', err);
      } finally {
        setLoading(false);
      }
    };

    initAuth();
  }, []);

  const login = async (data: LoginFormData) => {
    const response = await api.post('/v1/auth/login', data);
    const { user: loggedInUser, tokens } = response.data.data;

    localStorage.setItem('insuraa_token', tokens.accessToken);
    localStorage.setItem('insuraa_refresh_token', tokens.refreshToken);
    localStorage.setItem('insuraa_user', JSON.stringify(loggedInUser));

    setUser(loggedInUser);
    router.push('/customers');
  };

  const register = async (data: RegisterFormData) => {
    const response = await api.post('/v1/auth/register', data);
    const { user: registeredUser, tokens } = response.data.data;

    localStorage.setItem('insuraa_token', tokens.accessToken);
    localStorage.setItem('insuraa_refresh_token', tokens.refreshToken);
    localStorage.setItem('insuraa_user', JSON.stringify(registeredUser));

    setUser(registeredUser);
    router.push('/customers');
  };

  const logout = async () => {
    try {
      await api.post('/v1/auth/logout');
    } catch {
      // Ignore network failure on logout
    } finally {
      localStorage.removeItem('insuraa_token');
      localStorage.removeItem('insuraa_refresh_token');
      localStorage.removeItem('insuraa_user');
      setUser(null);
      router.push('/login');
    }
  };

  const refreshUser = async () => {
    try {
      const res = await api.get('/v1/auth/me');
      if (res.data.success && res.data.data?.user) {
        setUser(res.data.data.user);
        localStorage.setItem('insuraa_user', JSON.stringify(res.data.data.user));
      }
    } catch (err) {
      console.error('Failed to refresh user profile:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        refreshUser,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

