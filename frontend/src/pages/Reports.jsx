import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  ResponsiveContainer, 
  ComposedChart, 
  BarChart, 
  PieChart, 
  Bar, 
  Line, 
  Pie, 
  Cell, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend 
} from 'recharts';
import { BarChart3, Download, FileSpreadsheet, Lock, AlertCircle, TrendingUp, DollarSign, Calendar, Wrench } from 'lucide-react';
import api from '../services/api';
import { useAuthStore } from '../store/authStore';
import EmptyState from '../components/EmptyState';

const COLORS = ['#0d9488', '#0ea5e9', '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f59e0b'];

export default function Reports() {
  const currentUser = useAuthStore((state) => state.user);

  // Role Gate check
  const isAuthorized = currentUser?.role === 'admin' || currentUser?.role === 'asset_manager';

  // 1. Fetch Utilization Data
  const { data: utilizationData = [], isLoading: isLoadingUtil } = useQuery({
    queryKey: ['reports-utilization'],
    queryFn: async () => {
      const response = await api.get('/reports/utilization');
      return response.data;
    },
    enabled: isAuthorized,
  });

  // 2. Fetch Maintenance Frequency Data
  const { data: maintenanceData = [], isLoading: isLoadingMaint } = useQuery({
    queryKey: ['reports-maintenance'],
    queryFn: async () => {
      const response = await api.get('/reports/maintenance-frequency');
      return response.data;
    },
    enabled: isAuthorized,
  });

  // 3. Fetch Booking Heatmap Data
  const { data: bookingHeatmapData = [], isLoading: isLoadingHeatmap } = useQuery({
    queryKey: ['reports-heatmap'],
    queryFn: async () => {
      const response = await api.get('/reports/booking-heatmap');
      return response.data;
    },
    enabled: isAuthorized,
  });

  // 4. Fetch Department Summary Data
  const { data: departmentSummary = [], isLoading: isLoadingDept } = useQuery({
    queryKey: ['reports-dept-summary'],
    queryFn: async () => {
      const response = await api.get('/reports/department-summary');
      return response.data;
    },
    enabled: isAuthorized,
  });

  // CSV Exporter Helper
  const handleExportCsv = (data, filename) => {
    if (!data || data.length === 0) return;
    
    // Extract headers
    const headers = Object.keys(data[0]).join(',');
    
    // Build rows
    const rows = data.map((row) =>
      Object.values(row)
        .map((val) => {
          const stringVal = val === null || val === undefined ? '' : String(val);
          return `"${stringVal.replace(/"/g, '""')}"`;
        })
        .join(',')
    );
    
    // Create CSV content and download trigger
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Render Access Denied state if unauthorized
  if (!isAuthorized) {
    return (
      <div className="py-12 max-w-lg mx-auto">
        <EmptyState
          title="Access Restrained"
          description="Only system administrators and asset managers have authorization to view organization-wide analytical reports."
          actionLabel="Return to Dashboard"
          actionTarget="/dashboard"
        />
      </div>
    );
  }

  // Pre-process Booking Heatmap Data into a matrix grid
  const daysOfWeekLabels = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const hourSlots = Array.from({ length: 12 }, (_, i) => i + 8); // 8 AM to 7 PM

  // Find max count for heatmap color scale
  const maxBookingCount = bookingHeatmapData.length > 0 
    ? Math.max(...bookingHeatmapData.map((d) => d.booking_count)) 
    : 1;

  // Map day_of_week and hour_of_day keys to count
  const getBookingCount = (dayIdx, hour) => {
    const entry = bookingHeatmapData.find(
      (d) => d.day_of_week === dayIdx && d.hour_of_day === hour
    );
    return entry ? entry.booking_count : 0;
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Reports & Analytics</h2>
          <p className="text-slate-500 text-xs mt-1">
            Real-time aggregates of resource utilization, maintenance backlogs, and departmental acquisition metrics.
          </p>
        </div>
      </div>

      {/* Primary KPI Metrics Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-lg">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Avg Utilization Rate</p>
            <h4 className="text-lg font-bold text-slate-800 mt-0.5">
              {utilizationData.length > 0
                ? `${Math.round(utilizationData.reduce((acc, curr) => acc + curr.utilization_rate, 0) / utilizationData.length)}%`
                : '0%'}
            </h4>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-rose-50 text-rose-600 rounded-lg">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">System-wide Failures</p>
            <h4 className="text-lg font-bold text-slate-800 mt-0.5">
              {maintenanceData.reduce((acc, curr) => acc + curr.total_requests, 0)}
            </h4>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-lg">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Active Bookings</p>
            <h4 className="text-lg font-bold text-slate-800 mt-0.5">
              {bookingHeatmapData.reduce((acc, curr) => acc + curr.booking_count, 0)}
            </h4>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Acquisition Cost</p>
            <h4 className="text-lg font-bold text-slate-800 mt-0.5">
              ${departmentSummary.reduce((acc, curr) => acc + curr.total_cost, 0).toLocaleString()}
            </h4>
          </div>
        </div>
      </div>

      {/* Grid of Report Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Widget 1: Asset Utilization Rate */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-800">Asset Utilization Rate</h3>
              <p className="text-[10px] text-slate-400">Allocated vs. total registered assets grouped by category</p>
            </div>
            <button
              onClick={() => handleExportCsv(utilizationData, 'asset_utilization_report')}
              className="p-1.5 text-slate-500 hover:text-primary-600 border border-slate-200 hover:border-primary-200 rounded-lg transition"
              title="Export CSV"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>

          <div className="h-72 w-full">
            {isLoadingUtil ? (
              <div className="h-full bg-slate-50 rounded animate-pulse" />
            ) : utilizationData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-xs">No data available</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={utilizationData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="category" stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="allocated_assets" name="Allocated Assets" fill="#0d9488" radius={[4, 4, 0, 0]} barSize={20} />
                  <Bar dataKey="total_assets" name="Total Assets" fill="#cbd5e1" radius={[4, 4, 0, 0]} barSize={20} />
                  <Line type="monotone" dataKey="utilization_rate" name="Utilization Rate (%)" stroke="#6366f1" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Widget 2: Department Cost Summary */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-800">Acquisition Cost by Department</h3>
              <p className="text-[10px] text-slate-400">Total expenditure valuation for active allocated assets</p>
            </div>
            <button
              onClick={() => handleExportCsv(departmentSummary, 'department_valuation_report')}
              className="p-1.5 text-slate-500 hover:text-primary-600 border border-slate-200 hover:border-primary-200 rounded-lg transition"
              title="Export CSV"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>

          <div className="h-72 w-full flex flex-col md:flex-row items-center justify-center gap-6">
            {isLoadingDept ? (
              <div className="h-full w-full bg-slate-50 rounded animate-pulse" />
            ) : departmentSummary.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-xs">No data available</div>
            ) : (
              <>
                <div className="h-full w-full md:w-3/5">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={departmentSummary}
                        dataKey="total_cost"
                        nameKey="department_name"
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={85}
                        paddingAngle={2}
                      >
                        {departmentSummary.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => `$${value.toLocaleString()}`} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-full md:w-2/5 space-y-1.5 overflow-y-auto max-h-56 pr-2">
                  {departmentSummary.map((dept, index) => (
                    <div key={dept.department_id} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span 
                          className="w-3 h-3 rounded-full shrink-0" 
                          style={{ backgroundColor: COLORS[index % COLORS.length] }} 
                        />
                        <span className="truncate text-slate-600 font-medium">{dept.department_name}</span>
                      </div>
                      <span className="font-bold text-slate-700">${dept.total_cost.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Widget 3: Maintenance Frequency by Asset */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-800">Maintenance Request Frequency</h3>
              <p className="text-[10px] text-slate-400">Total vs. resolved maintenance logs by asset</p>
            </div>
            <button
              onClick={() => handleExportCsv(maintenanceData, 'maintenance_logs_report')}
              className="p-1.5 text-slate-500 hover:text-primary-600 border border-slate-200 hover:border-primary-200 rounded-lg transition"
              title="Export CSV"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>

          <div className="h-72 w-full">
            {isLoadingMaint ? (
              <div className="h-full bg-slate-50 rounded animate-pulse" />
            ) : maintenanceData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-xs">No maintenance logs registered</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={maintenanceData.slice(0, 10)} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="asset_tag" stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <Tooltip formatter={(value, name) => [value, name === 'total_requests' ? 'Total Requests' : 'Resolved Requests']} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="total_requests" name="Total Failures Raised" fill="#f43f5e" radius={[4, 4, 0, 0]} barSize={16} />
                  <Bar dataKey="resolved_requests" name="Resolved Issues" fill="#10b981" radius={[4, 4, 0, 0]} barSize={16} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Widget 4: Custom Booking Heatmap */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-800">Booking Schedule Heatmap</h3>
              <p className="text-[10px] text-slate-400">Total system bookings grouped by day-of-week and hour-of-day</p>
            </div>
            <button
              onClick={() => handleExportCsv(bookingHeatmapData, 'booking_heatmap_report')}
              className="p-1.5 text-slate-500 hover:text-primary-600 border border-slate-200 hover:border-primary-200 rounded-lg transition"
              title="Export CSV"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>

          <div className="w-full">
            {isLoadingHeatmap ? (
              <div className="h-64 bg-slate-50 rounded animate-pulse" />
            ) : bookingHeatmapData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-slate-400 text-xs">No bookings registered</div>
            ) : (
              <div className="overflow-x-auto">
                <div className="min-w-[450px] space-y-1">
                  {/* Grid X Header Days */}
                  <div className="flex items-center">
                    <div className="w-14 shrink-0" />
                    <div className="flex-1 grid grid-cols-7 gap-1 text-[9px] font-bold text-slate-400 text-center uppercase tracking-wider">
                      {daysOfWeekLabels.map((day) => (
                        <span key={day}>{day.substring(0, 3)}</span>
                      ))}
                    </div>
                  </div>

                  {/* Grid Matrix Rows */}
                  {hourSlots.map((hour) => {
                    const label = hour > 12 ? `${hour - 12} PM` : hour === 12 ? '12 PM' : `${hour} AM`;
                    return (
                      <div key={hour} className="flex items-center">
                        {/* Hour Y Label */}
                        <span className="w-14 shrink-0 text-[10px] text-slate-400 font-semibold font-mono text-right pr-2">
                          {label}
                        </span>
                        
                        {/* Heatmap Blocks */}
                        <div className="flex-1 grid grid-cols-7 gap-1">
                          {daysOfWeekLabels.map((_, dayIdx) => {
                            const count = getBookingCount(dayIdx, hour);
                            const intensity = count > 0 ? Math.max(0.15, Math.min(1, count / maxBookingCount)) : 0;
                            return (
                              <div
                                key={dayIdx}
                                className={`h-6 rounded flex items-center justify-center text-[10px] font-bold transition border ${
                                  count > 0 
                                    ? 'bg-primary-600 border-primary-700 text-white' 
                                    : 'bg-slate-50 border-slate-100 text-transparent'
                                }`}
                                style={{ opacity: count > 0 ? intensity : 1 }}
                                title={`${daysOfWeekLabels[dayIdx]} ${label}: ${count} bookings`}
                              >
                                {count > 0 ? count : ''}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
