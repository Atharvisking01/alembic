import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import api from '../services/api';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import StatusPill from '../components/StatusPill';
import EmptyState from '../components/EmptyState';
import SkeletonCard from '../components/SkeletonCard';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Package,
  User,
  ArrowLeftRight,
  ClipboardList,
  Calendar,
  AlertTriangle,
  RotateCcw,
  Check,
  X,
} from 'lucide-react';

// --- Zod Schemas ---
const allocateSchema = z.object({
  employee_id: z.string().min(1, 'Please select an employee'),
  department_id: z.string().optional(),
  expected_return_date: z.string().optional(),
});

const returnSchema = z.object({
  return_condition_notes: z.string().min(5, 'Return notes must be at least 5 characters'),
});

export default function Allocations() {
  const user = useAuthStore((state) => state.user);
  const addToast = useToastStore((state) => state.addToast);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('assets'); // 'assets' | 'transfers'
  const [assetStatusFilter, setAssetStatusFilter] = useState(''); // '' (all), 'available', 'allocated', 'reserved'

  // Modal controlled states
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [allocateModalOpen, setAllocateModalOpen] = useState(false);
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [returnModalOpen, setReturnModalOpen] = useState(false);

  // Active holder details for conflict modal
  const [currentHolderInfo, setCurrentHolderInfo] = useState(null);

  // --- 1. Queries ---
  
  // Fetch Assets
  const { data: assets = [], isLoading: assetsLoading } = useQuery({
    queryKey: ['allocations-assets', assetStatusFilter],
    queryFn: async () => {
      const params = {};
      if (assetStatusFilter) params.status = assetStatusFilter;
      const response = await api.get('/assets/', { params });
      return response.data;
    },
  });

  // Fetch Employees (for dropdown)
  const { data: employees = [] } = useQuery({
    queryKey: ['employees'],
    queryFn: async () => {
      const response = await api.get('/employees/');
      return response.data;
    },
  });

  // Fetch Departments (for dropdown)
  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => {
      const response = await api.get('/departments/');
      return response.data;
    },
  });

  // Fetch Active Allocations (to find active allocation_id for return)
  const { data: activeAllocations = [] } = useQuery({
    queryKey: ['active-allocations-list'],
    queryFn: async () => {
      const response = await api.get('/allocations/', { params: { status: 'active' } });
      return response.data;
    },
  });

  // Fetch Transfer Requests list
  const { data: transfers = [], isLoading: transfersLoading } = useQuery({
    queryKey: ['transfers-list'],
    queryFn: async () => {
      const response = await api.get('/transfer-requests/');
      return response.data;
    },
  });

  // --- 2. Mutations ---

  // Allocate Asset Mutation
  const allocateAssetMutation = useMutation({
    mutationFn: async (data) => {
      return api.post('/allocations/', {
        asset_id: selectedAsset.id,
        employee_id: parseInt(data.employee_id),
        department_id: data.department_id ? parseInt(data.department_id) : null,
        expected_return_date: data.expected_return_date || null,
      });
    },
    onSuccess: () => {
      addToast('Asset allocated successfully', 'success');
      setAllocateModalOpen(false);
      setSelectedAsset(null);
      resetAllocateForm();
      queryClient.invalidateQueries({ queryKey: ['allocations-assets'] });
      queryClient.invalidateQueries({ queryKey: ['active-allocations-list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
    },
    onError: (err) => {
      // Catch 409 conflict
      if (err.response?.status === 409) {
        const detail = err.response.data.detail;
        setCurrentHolderInfo({
          name: detail.current_holder || 'Another employee',
          id: detail.current_holder_id,
        });
        setAllocateModalOpen(false);
        setConflictModalOpen(true);
      } else {
        addToast(err.response?.data?.detail?.message || err.response?.data?.detail || 'Failed to allocate asset', 'error');
      }
    },
  });

  // Request Custody Transfer Mutation
  const requestTransferMutation = useMutation({
    mutationFn: async () => {
      return api.post('/transfer-requests/', {
        asset_id: selectedAsset.id,
        current_holder_id: currentHolderInfo.id,
      });
    },
    onSuccess: () => {
      addToast('Transfer request submitted to the current custody holder', 'success');
      setConflictModalOpen(false);
      setSelectedAsset(null);
      setCurrentHolderInfo(null);
      queryClient.invalidateQueries({ queryKey: ['transfers-list'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to request transfer', 'error');
    },
  });

  // Mark Returned Mutation
  const returnAssetMutation = useMutation({
    mutationFn: async (data) => {
      // Find active allocation id for this asset
      const activeAlloc = activeAllocations.find((a) => a.asset_id === selectedAsset.id);
      if (!activeAlloc) throw new Error('No active allocation found for this asset');
      
      return api.put(`/allocations/${activeAlloc.id}/return`, {
        return_condition_notes: data.return_condition_notes,
      });
    },
    onSuccess: () => {
      addToast('Asset checked in and marked as available', 'success');
      setReturnModalOpen(false);
      setSelectedAsset(null);
      resetReturnForm();
      queryClient.invalidateQueries({ queryKey: ['allocations-assets'] });
      queryClient.invalidateQueries({ queryKey: ['active-allocations-list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
    },
    onError: (err) => {
      addToast(err.message || err.response?.data?.detail || 'Failed to return asset', 'error');
    },
  });

  // Approve Transfer Mutation
  const approveTransferMutation = useMutation({
    mutationFn: async (id) => {
      return api.put(`/transfer-requests/${id}/approve`);
    },
    onSuccess: () => {
      addToast('Transfer request approved. Custody updated.', 'success');
      queryClient.invalidateQueries({ queryKey: ['transfers-list'] });
      queryClient.invalidateQueries({ queryKey: ['allocations-assets'] });
      queryClient.invalidateQueries({ queryKey: ['active-allocations-list'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to approve transfer', 'error');
    },
  });

  // Reject Transfer Mutation
  const rejectTransferMutation = useMutation({
    mutationFn: async (id) => {
      return api.put(`/transfer-requests/${id}/reject`);
    },
    onSuccess: () => {
      addToast('Transfer request rejected', 'success');
      queryClient.invalidateQueries({ queryKey: ['transfers-list'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to reject transfer', 'error');
    },
  });

  // --- 3. Forms ---
  const {
    register: registerAllocate,
    handleSubmit: handleAllocateSubmit,
    formState: { errors: allocateErrors },
    reset: resetAllocateForm,
  } = useForm({ resolver: zodResolver(allocateSchema) });

  const {
    register: registerReturn,
    handleSubmit: handleReturnSubmit,
    formState: { errors: returnErrors },
    reset: resetReturnForm,
  } = useForm({ resolver: zodResolver(returnSchema) });

  // --- 4. Handlers ---
  const handleAllocateClick = (asset) => {
    setSelectedAsset(asset);
    
    // Check if asset status is already allocated
    if (asset.status === 'allocated') {
      // Find current holder details from active allocations
      const activeAlloc = activeAllocations.find((a) => a.asset_id === asset.id);
      if (activeAlloc) {
        setCurrentHolderInfo({
          name: activeAlloc.employee_name || `Employee #${activeAlloc.employee_id}`,
          id: activeAlloc.employee_id,
        });
        setConflictModalOpen(true);
      } else {
        // Fallback: fetch details or just ask
        setCurrentHolderInfo({ name: 'Active Holder', id: asset.id });
        setConflictModalOpen(true);
      }
    } else {
      setAllocateModalOpen(true);
    }
  };

  const handleReturnClick = (asset) => {
    setSelectedAsset(asset);
    setReturnModalOpen(true);
  };

  // --- 5. Columns Config ---
  const assetColumns = [
    {
      key: 'asset_tag',
      label: 'Tag',
      sortable: true,
      render: (row) => <span className="font-mono font-bold text-slate-700">{row.asset_tag}</span>,
    },
    { key: 'name', label: 'Asset Name', sortable: true },
    { key: 'category_name', label: 'Category', sortable: true },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => <StatusPill status={row.status} />,
    },
    {
      key: 'holder',
      label: 'Current Custody',
      sortable: false,
      render: (row) => {
        if (row.status !== 'allocated') return <span className="text-slate-400 font-normal">Storage</span>;
        const alloc = activeAllocations.find((a) => a.asset_id === row.id);
        return alloc ? alloc.employee_name : <span className="text-slate-500 font-semibold">Allocated</span>;
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      sortable: false,
      numeric: true,
      render: (row) => {
        // Employees cannot allocate or return assets (must go through Department Head / Asset Manager / Admin)
        const canAction = ['admin', 'asset_manager', 'department_head'].includes(user?.role);
        if (!canAction) return null;

        return (
          <div className="flex justify-end gap-2">
            {row.status === 'allocated' && (
              <button
                onClick={() => handleReturnClick(row)}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-100 rounded-lg transition"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Check-in
              </button>
            )}
            <button
              onClick={() => handleAllocateClick(row)}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-primary-600 hover:bg-primary-50 border border-primary-100 rounded-lg transition"
            >
              <User className="w-3.5 h-3.5" /> Allocate
            </button>
          </div>
        );
      },
    },
  ];

  const transferColumns = [
    {
      key: 'asset_tag',
      label: 'Asset Tag',
      sortable: true,
      render: (row) => <span className="font-mono font-bold text-slate-700">{row.asset_tag}</span>,
    },
    { key: 'asset_name', label: 'Asset Name', sortable: true },
    { key: 'requester_name', label: 'Requested By', sortable: true },
    { key: 'current_holder_name', label: 'Current Holder', sortable: true },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => <StatusPill status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      sortable: false,
      numeric: true,
      render: (row) => {
        const canApprove = ['admin', 'asset_manager', 'department_head'].includes(user?.role);
        if (!canApprove || row.status !== 'requested') return null;

        return (
          <div className="flex justify-end gap-1.5">
            <button
              onClick={() => rejectTransferMutation.mutate(row.id)}
              className="p-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition"
              title="Reject Request"
            >
              <X className="w-4 h-4" />
            </button>
            <button
              onClick={() => approveTransferMutation.mutate(row.id)}
              className="p-1.5 text-emerald-600 hover:bg-emerald-50 border border-emerald-200 rounded-lg transition"
              title="Approve Request"
            >
              <Check className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Tab Select Header */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab('assets')}
          className={`flex items-center gap-2 pb-3 px-4 text-sm font-semibold border-b-2 text-center transition ${
            activeTab === 'assets'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <Package className="w-4 h-4" /> Asset Handover Directory
        </button>
        <button
          onClick={() => setActiveTab('transfers')}
          className={`flex items-center gap-2 pb-3 px-4 text-sm font-semibold border-b-2 text-center transition ${
            activeTab === 'transfers'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4" /> Transfer Authorization Log
        </button>
      </div>

      {/* ASSET ALLOCATION DIRECTORY VIEW */}
      {activeTab === 'assets' && (
        <div className="space-y-4">
          {/* Status Quick Filter Bar */}
          <div className="flex gap-4 p-4 border border-slate-200 bg-white rounded-xl shadow-xs items-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Filter Status:</span>
            <div className="flex gap-2">
              {[
                { value: '', label: 'All Assets' },
                { value: 'available', label: 'Available' },
                { value: 'allocated', label: 'Allocated' },
                { value: 'reserved', label: 'Reserved' },
              ].map((filter) => (
                <button
                  key={filter.value}
                  onClick={() => setAssetStatusFilter(filter.value)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition ${
                    assetStatusFilter === filter.value
                      ? 'bg-primary-50 border-primary-200 text-primary-600'
                      : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>

          <DataTable
            columns={assetColumns}
            data={assets}
            searchPlaceholder="Filter registry handover..."
          />
        </div>
      )}

      {/* TRANSFER REQUESTS LOG VIEW */}
      {activeTab === 'transfers' && (
        <div className="h-full flex flex-col">
          <DataTable
            columns={transferColumns}
            data={transfers}
            searchPlaceholder="Filter transfer authorization requests..."
          />
        </div>
      )}

      {/* --- Modals --- */}

      {/* 1. Allocate Asset Modal */}
      <Modal
        isOpen={allocateModalOpen}
        onClose={() => setAllocateModalOpen(false)}
        title={selectedAsset ? `Allocate Asset: ${selectedAsset.name}` : 'Allocate Asset'}
      >
        <form onSubmit={handleAllocateSubmit((data) => allocateAssetMutation.mutate(data))} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Select Employee</label>
            <select
              {...registerAllocate('employee_id')}
              className="py-2.5 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
            >
              <option value="">-- Choose Employee --</option>
              {employees.filter(e => e.status === 'active').map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.email})
                </option>
              ))}
            </select>
            {allocateErrors.employee_id && (
              <p className="mt-1 text-xs text-rose-600">{allocateErrors.employee_id.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Target Department (Optional)</label>
            <select
              {...registerAllocate('department_id')}
              className="py-2.5 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
            >
              <option value="">Auto-resolve from Employee</option>
              {departments.filter(d => d.status === 'active').map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Expected Return Date (Optional)</label>
            <input
              type="date"
              {...registerAllocate('expected_return_date')}
              className="py-2 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 font-mono"
            />
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <button
              type="button"
              onClick={() => setAllocateModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={allocateAssetMutation.isPending}
              className="px-4 py-2 text-white text-xs font-semibold bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition animate-pulse-once"
            >
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* 2. Allocation Conflict / Request Transfer Modal (PS Graded Flow) */}
      <Modal
        isOpen={conflictModalOpen}
        onClose={() => setConflictModalOpen(false)}
        title="Asset Custody Conflict"
        size="sm"
      >
        <div className="space-y-4 text-center">
          <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-full w-12 h-12 flex items-center justify-center mx-auto mb-2 animate-bounce-once">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-slate-800">Asset Already Occupied</h4>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              This asset is currently held by <span className="font-bold text-slate-800">{currentHolderInfo?.name}</span>. 
              You cannot allocate it directly until it is checked in.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-4">
            <button
              onClick={() => requestTransferMutation.mutate()}
              disabled={requestTransferMutation.isPending}
              className="w-full flex justify-center items-center gap-1.5 py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-primary-600 hover:bg-primary-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition"
            >
              <ArrowLeftRight className="w-4 h-4" /> Request Custody Transfer
            </button>
            <button
              type="button"
              onClick={() => setConflictModalOpen(false)}
              className="w-full py-2 px-4 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
            >
              Cancel & Close
            </button>
          </div>
        </div>
      </Modal>

      {/* 3. Mark Returned / Check-in Modal */}
      <Modal
        isOpen={returnModalOpen}
        onClose={() => setReturnModalOpen(false)}
        title={selectedAsset ? `Mark Asset Returned: ${selectedAsset.name}` : 'Check-in Asset'}
      >
        <form onSubmit={handleReturnSubmit((data) => returnAssetMutation.mutate(data))} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Condition Check-in Notes</label>
            <textarea
              placeholder="e.g. Returned in good condition, no physical damage..."
              rows={3}
              {...registerReturn('return_condition_notes')}
              className="py-2 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            />
            {returnErrors.return_condition_notes && (
              <p className="mt-1 text-xs text-rose-600">{returnErrors.return_condition_notes.message}</p>
            )}
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <button
              type="button"
              onClick={() => setReturnModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={returnAssetMutation.isPending}
              className="px-4 py-2 text-white text-xs font-semibold bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-rose-500 transition"
            >
              Check-in Asset
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
