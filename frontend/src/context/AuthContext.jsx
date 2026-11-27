import React, { createContext, useContext, useState, useEffect } from 'react';
import { authApi } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('applinex_user');
    try {
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  
  const [token, setToken] = useState(() => localStorage.getItem('applinex_token'));
  const [loading, setLoading] = useState(false);

  const refreshUser = async () => {
    if (!token) return null;
    try {
      const res = await authApi.getProfile();
      setUser(res.data);
      localStorage.setItem('applinex_user', JSON.stringify(res.data));
      return res.data;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    let isMounted = true;
    if (token) {
      authApi.getProfile()
        .then((res) => {
          if (!isMounted) return;
          setUser(res.data);
          localStorage.setItem('applinex_user', JSON.stringify(res.data));
        })
        .catch((err) => {
          if (!isMounted) return;
          if (err.response?.status === 401) {
            logout();
          }
        });
    }
    return () => {
      isMounted = false;
    };
  }, [token]);

  const login = async (emailOrData, maybePassword) => {
    setLoading(true);
    let email, password;
    if (typeof emailOrData === 'object' && emailOrData !== null) {
      email = String(emailOrData.email || '').trim();
      password = emailOrData.password;
    } else {
      email = String(emailOrData || '').trim();
      password = maybePassword;
    }

    try {
      const res = await authApi.login({ email, password });
      const { user: userData, tokens } = res.data;
      setUser(userData);
      setToken(tokens.access);
      localStorage.setItem('applinex_token', tokens.access);
      localStorage.setItem('applinex_refresh', tokens.refresh);
      localStorage.setItem('applinex_user', JSON.stringify(userData));
      setLoading(false);
      return { success: true, user: userData };
    } catch (err) {
      setLoading(false);
      const errMsg =
        err.response?.data?.error ||
        err.response?.data?.detail ||
        err.response?.data?.errors?.non_field_errors?.[0] ||
        'Invalid credentials.';
      return { success: false, error: errMsg };
    }
  };

  const register = async (userData) => {
    setLoading(true);
    try {
      const normalizedData = {
        ...userData,
        email: String(userData?.email || '').trim().toLowerCase(),
      };
      const res = await authApi.register(normalizedData);
      const { user: newUser, tokens } = res.data;
      setUser(newUser);
      setToken(tokens.access);
      localStorage.setItem('applinex_token', tokens.access);
      localStorage.setItem('applinex_refresh', tokens.refresh);
      localStorage.setItem('applinex_user', JSON.stringify(newUser));
      setLoading(false);
      return { success: true, user: newUser };
    } catch (err) {
      setLoading(false);
      const backendErrors = err.response?.data?.errors;
      const fallbackMsg = err.response?.data?.error || err.response?.data?.detail || 'Registration failed.';
      return { success: false, errors: backendErrors || { general: fallbackMsg } };
    }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('applinex_token');
    localStorage.removeItem('applinex_refresh');
    localStorage.removeItem('applinex_user');
  };

  const updateProfile = async (data) => {
    try {
      const res = await authApi.updateProfile(data);
      const updatedUser = res.data.user || res.data;
      setUser(updatedUser);
      localStorage.setItem('applinex_user', JSON.stringify(updatedUser));
      return { success: true, user: updatedUser };
    } catch (err) {
      const errorMsg = err.response?.data?.error || 
        (err.response?.data?.errors ? Object.values(err.response.data.errors).flat().join(', ') : 'Failed to update profile.');
      return { success: false, errors: err.response?.data?.errors, error: errorMsg };
    }
  };

  const uploadAvatar = async (file) => {
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await authApi.uploadAvatar(formData);
      setUser(res.data.user);
      localStorage.setItem('applinex_user', JSON.stringify(res.data.user));
      return { success: true, user: res.data.user, profile_image: res.data.profile_image };
    } catch (err) {
      return { success: false, error: err.response?.data?.error || 'Failed to upload photo.' };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || 'guest',
        token,
        isAuthenticated: !!token && !!user,
        loading,
        login,
        register,
        logout,
        updateProfile,
        uploadAvatar,
        refreshUser,
        setUser,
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
