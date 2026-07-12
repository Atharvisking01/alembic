import React, { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import SkeletonCard from './SkeletonCard';

/**
 * ProtectedRoute Component
 * Prevents access to page if user is not authenticated.
 * Attempts token refresh on load to restore the user session.
 */
export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isInitialized, refresh } = useAuthStore();

  useEffect(() => {
    if (!isInitialized) {
      refresh().catch(() => {
        // Suppress errors, as failed refresh means user needs to log in
      });
    }
  }, [isInitialized, refresh]);

  if (!isInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8 bg-slate-50">
        <div className="max-w-md w-full space-y-6">
          <div className="h-6 bg-slate-200 rounded w-1/3 mx-auto animate-pulse" />
          <SkeletonCard type="card" count={1} />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
