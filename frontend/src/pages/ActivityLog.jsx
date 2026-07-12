import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, Search, Calendar, Filter, X, Lock, ShieldAlert } from 'lucide-react';
import api from '../services/api';
import { useAuthStore } from '../store/authStore';
import EmptyState from '../components/EmptyState';

export default function ActivityLog() {
  const currentUser = useAuthStore((state) => state.user);

  // Role Gate check - only admin is allowed to see activity logs
  const isAdmin = currentUser?.role === 'admin';

  // Filters State
  const [actorFilter, setActorFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  // 1. Fetch Employees (to map actor_id to Name)
  const { data: employees = [], isLoading: isLoadingEmployees } = useQuery({
    queryKey: ['employees-log-mapping'],
    queryFn: async () => {
      const response = await api.get('/employees');
      return response.data;
    },
    enabled: isAdmin,
  });

  // 2. Fetch Activity Logs
  const { data: logs = [], isLoading: isLoadingLogs, refetch: refetchLogs } = useQuery({
    queryKey: ['activity-logs', actorFilter, entityFilter, dateFilter],
    queryFn: async () => {
      let url = '/activity-logs/?';
      const params = [];
      if (actorFilter) params.push(`actor=${actorFilter}`);
      if (entityFilter) params.push(`entity=${entityFilter}`);
      if (dateFilter) params.push(`date=${dateFilter}`);
      
      const response = await api.get(url + params.join('&'));
      return response.data;
    },
    enabled: isAdmin,
  });

  // Helper to map actor ID to Employee Name
  const getActorName = (actorId) => {
    const emp = employees.find((e) => e.id === actorId);
    return emp ? emp.name : `Employee (ID: ${actorId})`;
  };

  // Helper to format action tags beautifully
  const formatAction = (action) => {
    if (!action) return 'Unknown Action';
    return action
      .split(/[_-]/)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const handleResetFilters = () => {
    setActorFilter('');
    setEntityFilter('');
    setDateFilter('');
  };

  // Render Access Denied state if not admin
  if (!isAdmin) {
    return (
      <div className="py-12 max-w-lg mx-auto">
        <EmptyState
          title="Access Restrained"
          description="Only administrators have authorization to view system-wide activity audit logs."
          actionLabel="Return to Dashboard"
          actionTarget="/dashboard"
        />
      </div>
    );
  }

  // Predefined Entity Types matching backend services logs
  const entityTypes = [
    { value: 'asset', label: 'Asset' },
    { value: 'asset_category', label: 'Asset Category' },
    { value: 'department', label: 'Department' },
    { value: 'employee', label: 'Employee' },
    { value: 'allocation', label: 'Allocation' },
    { value: 'transfer_request', label: 'Transfer Request' },
    { value: 'booking', label: 'Resource Booking' },
    { value: 'maintenance_request', label: 'Maintenance Request' },
    { value: 'audit_cycle', label: 'Audit Cycle' },
  ];

  return (
    <div className="space-y-6">
      {/* Header Widget */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">System Activity Log</h2>
          <p className="text-slate-500 text-xs mt-1">Audit trail of all administrative and operations changes committed in the organization.</p>
        </div>
      </div>

      {/* Filter Widgets Panel */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
          <Filter className="w-4 h-4 text-slate-400" />
          <span>Filters</span>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
          {/* Actor Filter */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Performed By (Actor)</label>
            <select
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            >
              <option value="">All Employees...</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.email})
                </option>
              ))}
            </select>
          </div>

          {/* Entity Type Filter */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Module (Entity Type)</label>
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            >
              <option value="">All Modules...</option>
              {entityTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          {/* Date Filter */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Activity Date</label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            />
          </div>

          {/* Reset Action */}
          <div className="flex items-end">
            {(actorFilter || entityFilter || dateFilter) ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-650 font-bold text-xs rounded-lg transition"
              >
                <X className="w-3.5 h-3.5" />
                Clear Filters
              </button>
            ) : (
              <button
                disabled
                className="w-full py-2.5 px-4 bg-slate-50 text-slate-350 text-xs font-bold rounded-lg border border-slate-100 cursor-not-allowed text-center"
              >
                No Filters Applied
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Activity Logs Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoadingLogs || isLoadingEmployees ? (
          <div className="p-6 space-y-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 bg-slate-50 rounded animate-pulse" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs">
            No system activity logs found matching the filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 font-semibold bg-slate-50/50">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Entity Type</th>
                  <th className="py-3 px-4">Target (Entity ID)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-55/30 transition">
                    <td className="py-3.5 px-4 text-slate-600 font-mono">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800">
                      {getActorName(log.actor_id)}
                      <span className="text-[10px] text-slate-400 font-normal font-mono block">ID: #{log.actor_id}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200/80">
                        {formatAction(log.action)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-medium capitalize">
                      {String(log.entity_type).replace(/_/g, ' ')}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 font-mono">
                      {log.entity_id ? `ID: ${log.entity_id}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
