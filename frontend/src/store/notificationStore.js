import { create } from 'zustand';
import api from '../services/api';
import { useToastStore } from './toastStore';

export const useNotificationStore = create((set, get) => ({
  notifications: [],
  unreadCount: 0,
  lastFetchedAt: null,
  pollingIntervalId: null,

  fetchNotifications: async () => {
    try {
      const response = await api.get('/notifications');
      const notifications = response.data;
      const unreadCount = notifications.filter((n) => !n.is_read).length;
      
      set({
        notifications,
        unreadCount,
        lastFetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      set({ lastFetchedAt: get().lastFetchedAt || new Date().toISOString() });
    }
  },

  pollNewNotifications: async () => {
    const { lastFetchedAt, notifications } = get();
    if (!lastFetchedAt) {
      await get().fetchNotifications();
      return;
    }

    try {
      const response = await api.get(`/notifications?since=${encodeURIComponent(lastFetchedAt)}`);
      const newItems = response.data;

      if (newItems.length > 0) {
        newItems.forEach((item) => {
          useToastStore.getState().addToast(item.message, 'info');
        });

        const updatedList = [...newItems, ...notifications].slice(0, 50);
        const unreadCount = updatedList.filter((n) => !n.is_read).length;

        set({
          notifications: updatedList,
          unreadCount,
        });
      }
      
      set({ lastFetchedAt: new Date().toISOString() });
    } catch (error) {
      // Keep polling even on error
    }
  },

  markAsRead: async (id) => {
    try {
      await api.put(`/notifications/${id}/read`);
      
      set((state) => {
        const updated = state.notifications.map((n) =>
          n.id === id ? { ...n, is_read: true } : n
        );
        const unreadCount = updated.filter((n) => !n.is_read).length;
        return {
          notifications: updated,
          unreadCount,
        };
      });
    } catch (error) {
      // Silently fail
    }
  },

  markAllAsRead: async () => {
    try {
      const response = await api.put('/notifications/read-all');
      const notifications = response.data;
      set({
        notifications,
        unreadCount: 0,
      });
    } catch (error) {
      // Silently fail
    }
  },

  startPolling: () => {
    get().stopPolling();
    get().fetchNotifications();

    const intervalId = setInterval(() => {
      get().pollNewNotifications();
    }, 20000);

    set({ pollingIntervalId: intervalId });
  },

  stopPolling: () => {
    const intervalId = get().pollingIntervalId;
    if (intervalId) {
      clearInterval(intervalId);
      set({ pollingIntervalId: null });
    }
  },
}));
