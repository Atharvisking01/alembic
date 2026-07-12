import { create } from 'zustand';

let toastIdCounter = 0;

export const useToastStore = create((set) => ({
  toasts: [],
  
  addToast: (message, type = 'success') => {
    const id = ++toastIdCounter;
    const messageStr = typeof message === 'string' ? message : message?.message || message?.detail || 'An error occurred';
    
    set((state) => ({
      toasts: [...state.toasts, { id, message: messageStr, type }],
    }));

    const timeoutId = setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, 4000);

    return () => clearTimeout(timeoutId);
  },

  removeToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },
}));
