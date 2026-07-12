import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import KpiCard from '../components/KpiCard';
import EmptyState from '../components/EmptyState';
import SkeletonCard from '../components/SkeletonCard';
import Modal from '../components/Modal';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Package,
  Calendar,
  Wrench,
  ClipboardCheck,
  ArrowLeftRight,
  Clock,
  AlertTriangle,
  Play,
  Check,
  CheckCircle,
  X,
  FileSpreadsheet,
} from 'lucide-react';


// Validation Schema for raising maintenance request from dashboard
const maintenanceSchema = z.object({
  asset_id: z.string().min(1, 'Please select an asset'),
  issue_description: z.string().min(5, 'Issue description must be at least 5 characters'),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
});

export default function Dashboard() {
  const user = useAuthStore((state) => state.user);
  const addToast = useToastStore((state) => state.addToast);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  const [maintenanceModalOpen, setMaintenanceModalOpen] = useState(false);
  const [approvalTab, setApprovalTab] = useState('transfers'); // 'transfers' | 'maintenance'

  // --- 1. Queries ---
  
  // Dashboard Metrics
  const { data: metrics, isLoading: metricsLoading } = useQuery({
    queryKey: ['dashboard-metrics'],
    queryFn: async () => {
      const response = await api.get('/dashboard/');
      return response.data;
    },
  });

  // Active Allocations (to filter Overdue items)
  const { data: allocations, isLoading: allocsLoading } = useQuery({
    queryKey: ['active-allocations'],
    queryFn: async () => {
      const response = await api.get('/allocations/', { params: { status: 'active' } });
      return response.data;
    },
  });

  // User's own/bookable assets (for raising maintenance request dropdown)
  const { data: assets } = useQuery({
    queryKey: ['my-assets'],
    queryFn: async () => {
      const response = await api.get('/assets/');
      return response.data;
    },
    enabled: maintenanceModalOpen,
  });

  // Pending Transfer Requests (for Admin/Asset Manager/Dept Head)
  const showApprovals = ['admin', 'asset_manager', 'department_head'].includes(user?.role);
  const { data: pendingTransfers, isLoading: transfersLoading } = useQuery({
    queryKey: ['pending-transfers'],
    queryFn: async () => {
      const response = await api.get('/transfer-requests/', { params: { status: 'requested' } });
      return response.data;
    },
    enabled: showApprovals,
  });

  // Pending Maintenance Requests (for Admin/Asset Manager)
  const showMaintenanceApprovals = ['admin', 'asset_manager'].includes(user?.role);
  const { data: pendingMaintenance, isLoading: maintenanceLoading } = useQuery({
    queryKey: ['pending-maintenance-requests'],
    queryFn: async () => {
      const response = await api.get('/maintenance-requests/', { params: { status: 'pending' } });
      return response.data;
    },
    enabled: showMaintenanceApprovals,
  });

  // --- 2. Mutations ---

  // Approve Transfer
  const approveTransferMutation = useMutation({
    mutationFn: async (id) => {
      return api.put(`/transfer-requests/${id}/approve`);
    },
    onSuccess: () => {
      addToast('Transfer request approved and asset reallocated', 'success');
      queryClient.invalidateQueries({ queryKey: ['pending-transfers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      queryClient.invalidateQueries({ queryKey: ['active-allocations'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to approve transfer', 'error');
    },
  });

  // Reject Transfer
  const rejectTransferMutation = useMutation({
    mutationFn: async (id) => {
      return api.put(`/transfer-requests/${id}/reject`);
    },
    onSuccess: () => {
      addToast('Transfer request rejected', 'success');
      queryClient.invalidateQueries({ queryKey: ['pending-transfers'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to reject transfer', 'error');
    },
  });

  // Approve Maintenance
  const approveMaintenanceMutation = useMutation({
    mutationFn: async (id) => {
      return api.put(`/maintenance-requests/${id}/approve`);
    },
    onSuccess: () => {
      addToast('Maintenance request approved. Asset status marked under maintenance.', 'success');
      queryClient.invalidateQueries({ queryKey: ['pending-maintenance-requests'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to approve maintenance', 'error');
    },
  });

  // Reject Maintenance
  const rejectMaintenanceMutation = useMutation({
    mutationFn: async (id) => {
      return api.put(`/maintenance-requests/${id}/reject`);
    },
    onSuccess: () => {
      addToast('Maintenance request rejected', 'success');
      queryClient.invalidateQueries({ queryKey: ['pending-maintenance-requests'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to reject maintenance', 'error');
    },
  });

  // Raise Maintenance Request Form
  const {
    register: registerMaint,
    handleSubmit: handleMaintSubmit,
    formState: { errors: maintErrors },
    reset: resetMaintForm,
  } = useForm({
    resolver: zodResolver(maintenanceSchema),
    defaultValues: { priority: 'medium' },
  });

  const raiseMaintenanceMutation = useMutation({
    mutationFn: async (payload) => {
      return api.post('/maintenance-requests/', {
        asset_id: parseInt(payload.asset_id),
        issue_description: payload.issue_description,
        priority: payload.priority,
      });
    },
    onSuccess: () => {
      addToast('Maintenance request raised successfully', 'success');
      setMaintenanceModalOpen(false);
      resetMaintForm();
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to raise maintenance request', 'error');
    },
  });

  const handleRaiseMaintSubmit = (data) => {
    raiseMaintenanceMutation.mutate(data);
  };

  // --- 3. Compute Greeting & Date ---
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // --- 4. Filter Overdue Allocations ---
  const overdueAllocations = React.useMemo(() => {
    if (!allocations) return [];
    const todayStr = new Date().toISOString().split('T')[0];
    return allocations.filter((alloc) => {
      if (!alloc.expected_return_date) return false;
      return alloc.expected_return_date < todayStr && alloc.is_active;
    });
  }, [allocations]);

  const isPageLoading = metricsLoading || allocsLoading;

  return (
    <div className="space-y-8 font-sans">
      {/* Row 1: Header Greeting */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {getGreeting()}, {user?.name || 'User'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">{formattedDate}</p>
        </div>
      </div>

      {/* Row 2: KPI Metrics Cards */}
      {isPageLoading ? (
        <SkeletonCard type="card" count={3} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {user?.role === 'employee' ? (
            <>
              <KpiCard
                title="My Assets"
                value={metrics?.active_allocations || 0}
                icon={Package}
                color="primary"
                onClick={() => navigate('/allocations')}
                description="View currently allocated assets"
              />
              <KpiCard
                title="My Bookings"
                value={metrics?.upcoming_bookings || 0}
                icon={Calendar}
                color="blue"
                onClick={() => navigate('/bookings')}
                description="Manage upcoming room/device bookings"
              />
              <KpiCard
                title="My Requests"
                value={metrics?.pending_maintenance || 0}
                icon={Wrench}
                color="amber"
                onClick={() => navigate('/maintenance')}
                description="Pending maintenance requests"
              />
            </>
          ) : (
            <>
              <KpiCard
                title="Assets Available"
                value={metrics?.available_assets || 0}
                icon={Package}
                color="emerald"
                onClick={() => navigate('/assets')}
                description="Ready for allocation"
              />
              <KpiCard
                title="Assets Allocated"
                value={metrics?.allocated_assets || 0}
                icon={ArrowLeftRight}
                color="blue"
                onClick={() => navigate('/allocations')}
                description={`Total active: ${metrics?.active_allocations || 0}`}
              />
              <KpiCard
                title="Maintenance Requests"
                value={metrics?.pending_maintenance || 0}
                icon={Wrench}
                color="amber"
                onClick={() => navigate('/maintenance')}
                description="Awaiting technician assignment"
              />
              <KpiCard
                title="Active Bookings"
                value={metrics?.upcoming_bookings || 0}
                icon={Calendar}
                color="primary"
                onClick={() => navigate('/bookings')}
                description="Upcoming scheduled sessions"
              />
              {showApprovals && (
                <KpiCard
                  title="Pending Transfers"
                  value={pendingTransfers?.length || 0}
                  icon={ArrowLeftRight}
                  color="rose"
                  description="Transfers requiring authorization"
                />
              )}
              <KpiCard
                title="Open Audits"
                value={metrics?.open_audit_cycles || 0}
                icon={ClipboardCheck}
                color="slate"
                onClick={() => navigate('/audit')}
                description="Active physical audit cycles"
              />
            </>
          )}
        </div>
      )}

      {/* Row 3: Overdue items and Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Overdue Items */}
        <div className="lg:col-span-2 flex flex-col h-full">
          <div className="bg-white border border-rose-200 rounded-xl shadow-xs overflow-hidden flex-1 flex flex-col">
            <div className="px-5 py-4 border-b border-rose-100 bg-rose-50/50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-rose-800 flex items-center gap-2">
                <Clock className="w-5 h-5" /> Overdue Returns
              </h3>
              <span className="text-xs font-bold text-rose-700 bg-rose-100/60 px-2 py-0.5 rounded-full border border-rose-200">
                {overdueAllocations.length} items
              </span>
            </div>
            
            <div className="flex-1 overflow-x-auto min-h-[200px]">
              {isPageLoading ? (
                <div className="p-6"><SkeletonCard type="table" count={1} /></div>
              ) : overdueAllocations.length > 0 ? (
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold text-xs">
                    <tr>
                      <th className="py-2.5 px-4">Tag</th>
                      <th className="py-2.5 px-4">Asset</th>
                      <th className="py-2.5 px-4">Holder</th>
                      <th className="py-2.5 px-4">Expected Return</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overdueAllocations.map((alloc) => (
                      <tr key={alloc.id} className="hover:bg-slate-50/50 transition">
                        <td className="py-3 px-4 font-mono font-bold text-slate-600">{alloc.asset_tag}</td>
                        <td className="py-3 px-4 text-slate-800">{alloc.asset_name}</td>
                        <td className="py-3 px-4 text-slate-600">{alloc.employee_name}</td>
                        <td className="py-3 px-4 text-rose-600 font-semibold font-mono">{alloc.expected_return_date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="py-12">
                  <EmptyState
                    icon={Check}
                    title="All clear!"
                    description="No assets are currently overdue for return in your scope."
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Quick Actions */}
        <div className="flex flex-col">
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 flex-1 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">Quick Actions</h3>
              <p className="text-xs text-slate-400 mt-1">Common workflows available for your role</p>
            </div>
            
            <div className="space-y-3.5 mt-6 flex-1">
              {['admin', 'asset_manager'].includes(user?.role) && (
                <button
                  onClick={() => navigate('/assets?register=true')}
                  className="w-full flex items-center justify-between p-3.5 border border-slate-200 hover:border-primary-500 hover:bg-primary-50/20 rounded-xl text-left transition group"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary-50 text-primary-600 rounded-lg group-hover:bg-primary-100 transition">
                      <Package className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-slate-800">Register Asset</h4>
                      <p className="text-[10px] text-slate-400 mt-0.5">Add a new asset to registry</p>
                    </div>
                  </div>
                  <Play className="w-4 h-4 text-slate-300 group-hover:text-primary-600 transition" />
                </button>
              )}

              <button
                onClick={() => navigate('/bookings')}
                className="w-full flex items-center justify-between p-3.5 border border-slate-200 hover:border-primary-500 hover:bg-primary-50/20 rounded-xl text-left transition group"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-lg group-hover:bg-blue-100 transition">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-800">Book Resource</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">Reserve shared devices or rooms</p>
                  </div>
                </div>
                <Play className="w-4 h-4 text-slate-300 group-hover:text-blue-600 transition" />
              </button>

              <button
                onClick={() => setMaintenanceModalOpen(true)}
                className="w-full flex items-center justify-between p-3.5 border border-slate-200 hover:border-primary-500 hover:bg-primary-50/20 rounded-xl text-left transition group"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-50 text-amber-600 rounded-lg group-hover:bg-amber-100 transition">
                    <Wrench className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-800">Raise Maintenance</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">Report device issues/repairs</p>
                  </div>
                </div>
                <Play className="w-4 h-4 text-slate-300 group-hover:text-amber-600 transition" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: Pending Approvals list (Asset Manager/Admin only) */}
      {showApprovals && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between px-6 py-1.5 gap-4">
            {/* Tabs */}
            <div className="flex gap-2">
              <button
                onClick={() => setApprovalTab('transfers')}
                className={`py-3.5 px-4 text-xs font-semibold border-b-2 text-center transition ${
                  approvalTab === 'transfers'
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-slate-400 hover:text-slate-600'
                }`}
              >
                Pending Transfers ({pendingTransfers?.length || 0})
              </button>
              {showMaintenanceApprovals && (
                <button
                  onClick={() => setApprovalTab('maintenance')}
                  className={`py-3.5 px-4 text-xs font-semibold border-b-2 text-center transition ${
                    approvalTab === 'maintenance'
                      ? 'border-primary-600 text-primary-600'
                      : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`}
                >
                  Pending Maintenance ({pendingMaintenance?.length || 0})
                </button>
              )}
            </div>
          </div>

          <div className="p-6">
            {approvalTab === 'transfers' ? (
              transfersLoading ? (
                <SkeletonCard type="table" count={1} />
              ) : pendingTransfers && pendingTransfers.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold text-xs">
                      <tr>
                        <th className="py-2.5 px-4">Tag</th>
                        <th className="py-2.5 px-4">Asset</th>
                        <th className="py-2.5 px-4">Requester</th>
                        <th className="py-2.5 px-4">Current Holder</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pendingTransfers.map((req) => (
                        <tr key={req.id} className="hover:bg-slate-50/50 transition">
                          <td className="py-3 px-4 font-mono font-bold text-slate-600">{req.asset_tag}</td>
                          <td className="py-3 px-4 text-slate-800">{req.asset_name}</td>
                          <td className="py-3 px-4 text-slate-600">{req.requester_name}</td>
                          <td className="py-3 px-4 text-slate-600">{req.current_holder_name}</td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() => rejectTransferMutation.mutate(req.id)}
                                className="p-1 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition"
                                title="Reject Request"
                              >
                                <X className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => approveTransferMutation.mutate(req.id)}
                                className="p-1 text-emerald-600 hover:bg-emerald-50 border border-emerald-200 rounded-lg transition"
                                title="Approve Request"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  icon={CheckCircle}
                  title="All transfers resolved"
                  description="No pending asset transfer requests to review."
                />
              )
            ) : (
              // Maintenance Tab (only visible to admin/asset manager)
              maintenanceLoading ? (
                <SkeletonCard type="table" count={1} />
              ) : pendingMaintenance && pendingMaintenance.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold text-xs">
                      <tr>
                        <th className="py-2.5 px-4">Tag</th>
                        <th className="py-2.5 px-4">Asset</th>
                        <th className="py-2.5 px-4">Raiser</th>
                        <th className="py-2.5 px-4">Issue Description</th>
                        <th className="py-2.5 px-4">Priority</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pendingMaintenance.map((req) => (
                        <tr key={req.id} className="hover:bg-slate-50/50 transition">
                          <td className="py-3 px-4 font-mono font-bold text-slate-600">{req.asset_tag}</td>
                          <td className="py-3 px-4 text-slate-800">{req.asset_name}</td>
                          <td className="py-3 px-4 text-slate-600">{req.raiser_name}</td>
                          <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{req.issue_description}</td>
                          <td className="py-3 px-4">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              req.priority === 'critical' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                              req.priority === 'high' ? 'bg-orange-50 text-orange-700 border-orange-200' :
                              req.priority === 'medium' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                              'bg-slate-50 text-slate-600 border-slate-200'
                            }`}>
                              {req.priority}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() => rejectMaintenanceMutation.mutate(req.id)}
                                className="p-1 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition"
                                title="Reject Issue"
                              >
                                <X className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => approveMaintenanceMutation.mutate(req.id)}
                                className="p-1 text-emerald-600 hover:bg-emerald-50 border border-emerald-200 rounded-lg transition"
                                title="Approve & Send to Repair"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  icon={CheckCircle}
                  title="No issues pending"
                  description="No pending maintenance requests to review."
                />
              )
            )}
          </div>
        </div>
      )}

      {/* Raise Maintenance Request Modal */}
      <Modal
        isOpen={maintenanceModalOpen}
        onClose={() => setMaintenanceModalOpen(false)}
        title="Raise Maintenance Request"
      >
        <form onSubmit={handleMaintSubmit(handleRaiseMaintSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Select Asset</label>
            <select
              {...registerMaint('asset_id')}
              className="py-2.5 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            >
              <option value="">-- Choose Asset --</option>
              {assets?.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.name} ({asset.asset_tag})
                </option>
              ))}
            </select>
            {maintErrors.asset_id && (
              <p className="mt-1 text-xs text-rose-600">{maintErrors.asset_id.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Issue Description</label>
            <textarea
              placeholder="Describe the problem in detail..."
              rows={3}
              {...registerMaint('issue_description')}
              className="py-2 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            />
            {maintErrors.issue_description && (
              <p className="mt-1 text-xs text-rose-600">{maintErrors.issue_description.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Priority</label>
            <div className="grid grid-cols-4 gap-2">
              {['low', 'medium', 'high', 'critical'].map((prio) => (
                <label
                  key={prio}
                  className="flex flex-col items-center justify-center p-2.5 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50 text-center transition capitalize font-medium text-xs select-none"
                >
                  <input
                    type="radio"
                    value={prio}
                    {...registerMaint('priority')}
                    className="sr-only"
                  />
                  <span>{prio}</span>
                </label>
              ))}
            </div>
            {maintErrors.priority && (
              <p className="mt-1 text-xs text-rose-600">{maintErrors.priority.message}</p>
            )}
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <button
              type="button"
              onClick={() => setMaintenanceModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={raiseMaintenanceMutation.isPending}
              className="px-4 py-2 text-white text-xs font-semibold bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition"
            >
              Raise Request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
