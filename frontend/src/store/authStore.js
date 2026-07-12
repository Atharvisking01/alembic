import { create } from 'zustand';
import axios from 'axios';
import api, { setAuthStoreRef } from '../services/api';

function decodeJWT(token) {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (e) {
    return null;
  }
}

async function fetchUserProfile(userId, accessToken) {
  try {
    const response = await axios.get(
      `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/employees`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const employees = response.data;
    const current = employees.find((emp) => emp.id === userId);
    return current || null;
  } catch (e) {
    return null;
  }
}

export const useAuthStore = create((set, get) => {
  setTimeout(() => setAuthStoreRef({ getState: get }), 0);

  return {
    accessToken: null,
    user: null,
    isAuthenticated: false,
    isInitialized: false,

    setUser: (user) => set({ user }),

    login: async (email, password) => {
      try {
        const response = await api.post('/auth/login', { email, password });
        const { access_token } = response.data;
        const payload = decodeJWT(access_token);
        if (!payload) throw new Error('Invalid token received');
        const userId = parseInt(payload.sub);

        const profile = await fetchUserProfile(userId, access_token);

        set({
          accessToken: access_token,
          user: {
            id: userId,
            email: payload.email,
            role: payload.role,
            departmentId: payload.department_id,
            name: profile ? profile.name : payload.email.split('@')[0],
            status: profile ? profile.status : 'active',
          },
          isAuthenticated: true,
          isInitialized: true,
        });
        return response.data;
      } catch (error) {
        throw error.response?.data?.detail || error.message || 'Login failed';
      }
    },

    signup: async (name, email, password) => {
      try {
        const response = await api.post('/auth/signup', { name, email, password });
        const { access_token } = response.data;
        const payload = decodeJWT(access_token);
        if (!payload) throw new Error('Invalid token received');
        const userId = parseInt(payload.sub);

        const profile = await fetchUserProfile(userId, access_token);

        set({
          accessToken: access_token,
          user: {
            id: userId,
            email: payload.email,
            role: payload.role,
            departmentId: payload.department_id,
            name: profile ? profile.name : name,
            status: profile ? profile.status : 'active',
          },
          isAuthenticated: true,
          isInitialized: true,
        });
        return response.data;
      } catch (error) {
        throw error.response?.data?.detail || error.message || 'Signup failed';
      }
    },

    refresh: async () => {
      try {
        const response = await axios.post(
          `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/auth/refresh`,
          {},
          { withCredentials: true }
        );
        const { access_token } = response.data;
        const payload = decodeJWT(access_token);
        if (!payload) throw new Error('Invalid token received');
        const userId = parseInt(payload.sub);

        const profile = await fetchUserProfile(userId, access_token);

        set({
          accessToken: access_token,
          user: {
            id: userId,
            email: payload.email,
            role: payload.role,
            departmentId: payload.department_id,
            name: profile ? profile.name : payload.email.split('@')[0],
            status: profile ? profile.status : 'active',
          },
          isAuthenticated: true,
          isInitialized: true,
        });
        return access_token;
      } catch (error) {
        set({
          accessToken: null,
          user: null,
          isAuthenticated: false,
          isInitialized: true,
        });
        throw error;
      }
    },

    logout: () => {
      set({
        accessToken: null,
        user: null,
        isAuthenticated: false,
        isInitialized: true,
      });
    },
  };
});
