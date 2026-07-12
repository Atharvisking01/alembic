import React from 'react';
import { useAuthStore } from '../store/authStore';

/**
 * RoleGate Component
 * Wraps children and renders them only if the logged-in user has one of the allowedRoles.
 * 
 * @param {string[]} allowedRoles - List of roles permitted to view the children.
 * @param {React.ReactNode} children - The elements to render.
 * @param {React.ReactNode} [fallback=null] - Optional element to render if role mismatch.
 */
export default function RoleGate({ allowedRoles, children, fallback = null }) {
  const user = useAuthStore((state) => state.user);
  
  if (!user || !allowedRoles.includes(user.role)) {
    return fallback;
  }
  
  return <>{children}</>;
}
