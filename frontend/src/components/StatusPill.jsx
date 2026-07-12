import React from 'react';

/**
 * StatusPill Component
 * Renders status texts as colored capsules based on PRD specifications.
 * 
 * Palette:
 * - Green (Emerald): Available, Verified, Resolved, Active
 * - Amber: Reserved, Pending, In Progress, Ongoing, Upcoming, Approved, Technician Assigned
 * - Red (Rose): Overdue, Missing, Rejected, Lost, Retired, Disposed, Cancelled, Inactive, Critical, High
 * - Blue: Allocated, In Transit, Under Maintenance, Medium, Low
 * 
 * @param {string} status - The status text to display
 */
export default function StatusPill({ status = '' }) {
  const normStatus = String(status).toLowerCase().trim();

  // Color Mapping
  let bgClass = 'bg-slate-100 text-slate-700 border-slate-200';

  if (['available', 'verified', 'resolved', 'active', 'ok', 'completed'].includes(normStatus)) {
    // Green
    bgClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (['reserved', 'pending', 'in_progress', 'ongoing', 'upcoming', 'approved', 'technician_assigned'].includes(normStatus)) {
    // Amber
    bgClass = 'bg-amber-50 text-amber-700 border-amber-200';
  } else if (['overdue', 'missing', 'rejected', 'lost', 'retired', 'disposed', 'cancelled', 'inactive', 'critical', 'high'].includes(normStatus)) {
    // Red
    bgClass = 'bg-rose-50 text-rose-700 border-rose-200';
  } else if (['allocated', 'in_transit', 'under_maintenance', 'medium', 'low'].includes(normStatus)) {
    // Blue
    bgClass = 'bg-blue-50 text-blue-700 border-blue-200';
  }

  // Capitalize first letter of each word for clean presentation
  const displayName = status
    ? status
        .split(/[_-]/)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ')
    : 'Unknown';

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${bgClass}`}>
      {displayName}
    </span>
  );
}
