import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Check, X, UserPlus, Play, CheckCircle2, Wrench, AlertTriangle, FileText, Upload } from 'lucide-react';
import api from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import StatusPill from '../components/StatusPill';
import Drawer from '../components/Drawer';
import Modal from '../components/Modal';

export default function Maintenance() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const { addToast } = useToastStore();

  const isStaff = currentUser?.role === 'admin' || currentUser?.role === 'asset_manager';

  // State
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [isRaiseModalOpen, setIsRaiseModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false);
  
  // Assign Tech Form State
  const [technicianName, setTechnicianName] = useState('');
  
  // Resolve Form State
  const [resolutionNotes, setResolutionNotes] = useState(''); // Keep in state, optional in API

  // Show Rejected Toggle
  const [showRejected, setShowRejected] = useState(false);

  // Raise Request Form State
  const [raiseForm, setRaiseForm] = useState({
    assetId: '',
    issueDescription: '',
    priority: 'medium',
  });
  const [selectedPhoto, setSelectedPhoto] = useState(null);

  // 1. Fetch Maintenance Requests
  const { data: requests = [], isLoading: isLoadingRequests } = useQuery({
    queryKey: ['maintenance-requests'],
    queryFn: async () => {
      const response = await api.get('/maintenance-requests/');
      return response.data;
    },
  });

  // 2. Fetch Allocations (for raising requests)
  const { data: allocations = [], isLoading: isLoadingAllocations } = useQuery({
    queryKey: ['active-allocations-maintenance'],
    queryFn: async () => {
      const response = await api.get('/allocations?status=active');
      return response.data;
    },
  });

  // 3. Fetch all assets (for admin/manager raising requests)
  const { data: assets = [] } = useQuery({
    queryKey: ['assets-maintenance'],
    queryFn: async () => {
      const response = await api.get('/assets');
      return response.data;
    },
    enabled: isStaff,
  });

  // Determine which assets the user can raise maintenance for
  const availableAssetsForBooking = isStaff
    ? assets
    : allocations.map((alloc) => ({
        id: alloc.asset_id,
        name: alloc.asset_name,
        asset_tag: alloc.asset_tag,
      }));

  // Mutations
  const raiseMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post('/maintenance-requests/', payload);
      return response.data;
    },
    onSuccess: async (data) => {
      // Upload photo if present
      if (selectedPhoto) {
        const formData = new FormData();
        formData.append('file', selectedPhoto);
        try {
          await api.post(`/maintenance-requests/${data.id}/photo`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
        } catch (photoErr) {
          addToast('Request raised but photo upload failed', 'warning');
        }
      }
      addToast('Maintenance request raised successfully.', 'success');
      setIsRaiseModalOpen(false);
      setRaiseForm({ assetId: '', issueDescription: '', priority: 'medium' });
      setSelectedPhoto(null);
      queryClient.invalidateQueries({ queryKey: ['maintenance-requests'] });
    },
    onError: (error) => {
      addToast(error.response?.data?.detail || 'Failed to raise request', 'error');
    },
  });

  const approveMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.put(`/maintenance-requests/${id}/approve`);
      return response.data;
    },
    onSuccess: (data) => {
      addToast('Request approved.', 'success');
      setSelectedRequest(data);
      queryClient.invalidateQueries({ queryKey: ['maintenance-requests'] });
    },
    onError: (error) => {
      addToast(error.response?.data?.detail || 'Failed to approve request', 'error');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.put(`/maintenance-requests/${id}/reject`);
      return response.data;
    },
    onSuccess: (data) => {
      addToast('Request rejected.', 'success');
      setSelectedRequest(data);
      queryClient.invalidateQueries({ queryKey: ['maintenance-requests'] });
    },
    onError: (error) => {
      addToast(error.response?.data?.detail || 'Failed to reject request', 'error');
    },
  });

  const assignTechMutation = useMutation({
    mutationFn: async ({ id, technician_name }) => {
      const response = await api.put(`/maintenance-requests/${id}/assign-technician`, { technician_name });
      return response.data;
    },
    onSuccess: (data) => {
      addToast('Technician assigned successfully.', 'success');
      setSelectedRequest(data);
      setIsAssignModalOpen(false);
      setTechnicianName('');
      queryClient.invalidateQueries({ queryKey: ['maintenance-requests'] });
    },
    onError: (error) => {
      addToast(error.response?.data?.detail || 'Failed to assign technician', 'error');
    },
  });

  const startWorkMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.put(`/maintenance-requests/${id}/in-progress`);
      return response.data;
    },
    onSuccess: (data) => {
      addToast('Maintenance started.', 'success');
      setSelectedRequest(data);
      queryClient.invalidateQueries({ queryKey: ['maintenance-requests'] });
    },
    onError: (error) => {
      addToast(error.response?.data?.detail || 'Failed to start maintenance', 'error');
    },
  });

  const resolveMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.put(`/maintenance-requests/${id}/resolve`);
      return response.data;
    },
    onSuccess: (data) => {
      addToast('Maintenance request resolved successfully.', 'success');
      setSelectedRequest(null);
      setIsResolveModalOpen(false);
      setResolutionNotes('');
      queryClient.invalidateQueries({ queryKey: ['maintenance-requests'] });
    },
    onError: (error) => {
      addToast(error.response?.data?.detail || 'Failed to resolve request', 'error');
    },
  });

  // Board columns configuration
  const columns = [
    { key: 'pending', title: 'Pending Approval', color: 'border-t-amber-500' },
    { key: 'approved', title: 'Approved', color: 'border-t-blue-500' },
    { key: 'technician_assigned', title: 'Technician Assigned', color: 'border-t-indigo-500' },
    { key: 'in_progress', title: 'In Progress', color: 'border-t-purple-500' },
    { key: 'resolved', title: 'Resolved', color: 'border-t-emerald-500' },
  ];

  // Group requests by status
  const groupedRequests = requests.reduce((acc, req) => {
    const status = req.status || 'pending';
    if (!acc[status]) acc[status] = [];
    acc[status].push(req);
    return acc;
  }, {});

  const handleRaiseSubmit = (e) => {
    e.preventDefault();
    if (!raiseForm.assetId) {
      addToast('Please select an asset', 'error');
      return;
    }
    raiseMutation.mutate({
      asset_id: parseInt(raiseForm.assetId),
      issue_description: raiseForm.issueDescription,
      priority: raiseForm.priority,
    });
  };

  const handleAssignSubmit = (e) => {
    e.preventDefault();
    if (!technicianName.trim()) {
      addToast('Please enter a technician name', 'error');
      return;
    }
    assignTechMutation.mutate({
      id: selectedRequest.id,
      technician_name: technicianName,
    });
  };

  const handleResolveSubmit = (e) => {
    e.preventDefault();
    resolveMutation.mutate(selectedRequest.id);
  };

  return (
    <div className="space-y-6">
      {/* Header Widget */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Maintenance Management</h2>
          <p className="text-slate-500 text-xs mt-1">Track system issues, approve requests, and assign technicians to resolve equipment malfunctions.</p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => setShowRejected(!showRejected)}
            className={`px-3.5 py-2.5 rounded-lg border text-xs font-semibold transition ${
              showRejected
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {showRejected ? 'Hide Rejected' : 'Show Rejected'}
          </button>
          <button
            onClick={() => setIsRaiseModalOpen(true)}
            className="flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white font-semibold text-xs px-4 py-2.5 rounded-lg shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Raise Request
          </button>
        </div>
      </div>

      {/* Kanban Board Container */}
      {isLoadingRequests ? (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-96 bg-white border border-slate-200 rounded-xl p-4 animate-pulse space-y-4">
              <div className="h-4 bg-slate-100 rounded w-1/2" />
              <div className="h-20 bg-slate-50 rounded" />
              <div className="h-20 bg-slate-50 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col md:flex-row gap-4 overflow-x-auto pb-4">
          {/* Main columns */}
          {columns.map((col) => {
            const list = groupedRequests[col.key] || [];
            return (
              <div
                key={col.key}
                className="flex-1 min-w-[250px] bg-slate-50 border border-slate-200/80 rounded-xl p-4 flex flex-col max-h-[70vh]"
              >
                {/* Column Header */}
                <div className={`border-t-4 ${col.color} pt-2 pb-3 mb-3 flex items-center justify-between`}>
                  <h3 className="font-bold text-xs text-slate-700 uppercase tracking-wider">
                    {col.title}
                  </h3>
                  <span className="text-[10px] font-bold text-slate-400 bg-slate-200/80 px-2 py-0.5 rounded-full">
                    {list.length}
                  </span>
                </div>

                {/* Cards Container */}
                <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                  {list.length === 0 ? (
                    <div className="py-8 text-center text-slate-400 text-xs italic border-2 border-dashed border-slate-200 rounded-lg bg-white/40">
                      No requests
                    </div>
                  ) : (
                    list.map((req) => (
                      <div
                        key={req.id}
                        onClick={() => setSelectedRequest(req)}
                        className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs hover:shadow-md hover:border-primary-400 cursor-pointer transition flex flex-col gap-2"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <p className="font-bold text-xs text-slate-800 line-clamp-2 leading-snug">
                            {req.issue_description || 'No description provided'}
                          </p>
                          <StatusPill status={req.priority} />
                        </div>

                        {req.asset_photo_url && (
                          <img
                            src={`http://localhost:8000${req.asset_photo_url}`}
                            alt="Asset"
                            className="w-full h-24 object-cover rounded-lg mt-1 border border-slate-100"
                          />
                        )}

                        <div className="border-t border-slate-100 pt-2.5 mt-1 flex items-center justify-between text-[10px] text-slate-400">
                          <span className="font-medium truncate max-w-[120px]">{req.asset_name}</span>
                          <span className="font-mono">{req.asset_tag}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}

          {/* Rejected Column (if toggled) */}
          {showRejected && (
            <div className="flex-1 min-w-[250px] bg-rose-50/20 border border-rose-100 rounded-xl p-4 flex flex-col max-h-[70vh]">
              <div className="border-t-4 border-t-rose-500 pt-2 pb-3 mb-3 flex items-center justify-between">
                <h3 className="font-bold text-xs text-rose-700 uppercase tracking-wider">
                  Rejected Requests
                </h3>
                <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                  {(groupedRequests['rejected'] || []).length}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {(groupedRequests['rejected'] || []).length === 0 ? (
                  <div className="py-8 text-center text-rose-400/60 text-xs italic border-2 border-dashed border-rose-100 rounded-lg">
                    No rejected requests
                  </div>
                ) : (
                  (groupedRequests['rejected'] || []).map((req) => (
                    <div
                      key={req.id}
                      onClick={() => setSelectedRequest(req)}
                      className="bg-white p-3.5 rounded-xl border border-rose-100/80 shadow-xs hover:shadow-md cursor-pointer transition flex flex-col gap-2"
                    >
                      <p className="font-bold text-xs text-slate-700 line-clamp-2 leading-snug">
                        {req.issue_description}
                      </p>
                      <div className="border-t border-slate-100 pt-2.5 mt-1 flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-medium truncate max-w-[120px]">{req.asset_name}</span>
                        <span className="font-mono">{req.asset_tag}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Detail Drawer */}
      <Drawer
        isOpen={!!selectedRequest}
        onClose={() => setSelectedRequest(null)}
        title={`Maintenance Details — #${selectedRequest?.id}`}
        footer={
          selectedRequest && isStaff && selectedRequest.status !== 'resolved' && selectedRequest.status !== 'rejected' && (
            <div className="flex items-center gap-2">
              {selectedRequest.status === 'pending' && (
                <>
                  <button
                    onClick={() => rejectMutation.mutate(selectedRequest.id)}
                    className="flex items-center gap-1 bg-rose-50 hover:bg-rose-100 text-rose-700 px-3.5 py-2 border border-rose-200 rounded-lg text-xs font-semibold transition"
                  >
                    <X className="w-3.5 h-3.5" />
                    Reject
                  </button>
                  <button
                    onClick={() => approveMutation.mutate(selectedRequest.id)}
                    className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg text-xs font-semibold transition"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve
                  </button>
                </>
              )}
              {selectedRequest.status === 'approved' && (
                <button
                  onClick={() => setIsAssignModalOpen(true)}
                  className="flex items-center gap-1 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg text-xs font-semibold transition"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Assign Technician
                </button>
              )}
              {selectedRequest.status === 'technician_assigned' && (
                <button
                  onClick={() => startWorkMutation.mutate(selectedRequest.id)}
                  className="flex items-center gap-1 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-xs font-semibold transition"
                >
                  <Play className="w-3.5 h-3.5" />
                  Start Maintenance
                </button>
              )}
              {selectedRequest.status === 'in_progress' && (
                <button
                  onClick={() => setIsResolveModalOpen(true)}
                  className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-semibold transition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark Resolved
                </button>
              )}
            </div>
          )
        }
      >
        {selectedRequest && (
          <div className="space-y-6">
            {/* Status & Priority */}
            <div className="flex items-center justify-between bg-slate-50 border border-slate-100 p-4 rounded-xl">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Status</p>
                <div className="mt-1">
                  <StatusPill status={selectedRequest.status} />
                </div>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Priority</p>
                <div className="mt-1">
                  <StatusPill status={selectedRequest.priority} />
                </div>
              </div>
            </div>

            {/* Asset Card */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Asset Info</h4>
              <div className="flex items-start gap-3 bg-white p-3.5 border border-slate-200 rounded-xl">
                <div className="p-2.5 bg-slate-100 rounded-lg text-slate-500 shrink-0">
                  <Wrench className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-xs text-slate-800">{selectedRequest.asset_name}</p>
                  <p className="text-[10px] text-slate-500 font-mono mt-0.5">Tag: {selectedRequest.asset_tag}</p>
                </div>
              </div>
            </div>

            {/* Issue Description */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Issue Description</h4>
              <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl text-xs text-slate-700 leading-relaxed font-sans whitespace-pre-line">
                {selectedRequest.issue_description || 'No description provided.'}
              </div>
            </div>

            {/* Photo URL (Maintenance specific uploaded photo) */}
            {selectedRequest.photo_url && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Reported Image</h4>
                <img
                  src={`http://localhost:8000${selectedRequest.photo_url}`}
                  alt="Reported Issue Photo"
                  className="w-full max-h-56 object-cover rounded-xl border border-slate-200"
                />
              </div>
            )}

            {/* Technician Info */}
            {selectedRequest.technician_name && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Assigned Technician</h4>
                <div className="bg-white p-3.5 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">{selectedRequest.technician_name}</span>
                  <span className="text-[10px] text-slate-400 font-mono">Assigned</span>
                </div>
              </div>
            )}

            {/* Metadata info */}
            <div className="border-t border-slate-100 pt-4 space-y-2.5 text-[10px] text-slate-400 font-mono">
              <p>Raised By ID: {selectedRequest.raised_by} {selectedRequest.raiser_name && `(${selectedRequest.raiser_name})`}</p>
              <p>Created At: {new Date(selectedRequest.created_at).toLocaleString()}</p>
              {selectedRequest.resolved_at && (
                <p className="text-emerald-600 font-bold">Resolved At: {new Date(selectedRequest.resolved_at).toLocaleString()}</p>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Raise Request Modal */}
      <Modal
        isOpen={isRaiseModalOpen}
        onClose={() => setIsRaiseModalOpen(false)}
        title="Raise Maintenance Request"
      >
        <form onSubmit={handleRaiseSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Choose Asset</label>
            {availableAssetsForBooking.length === 0 ? (
              <div className="flex items-start gap-2 bg-amber-50 border border-amber-100 p-3 rounded-lg text-amber-800 text-[11px]">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                <p>No active allocations. You can only raise maintenance requests for assets currently allocated to you.</p>
              </div>
            ) : (
              <select
                value={raiseForm.assetId}
                onChange={(e) => setRaiseForm((prev) => ({ ...prev, assetId: e.target.value }))}
                className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
                required
              >
                <option value="" disabled>Select an allocated asset...</option>
                {availableAssetsForBooking.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.name} ({asset.asset_tag})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Priority Level</label>
            <select
              value={raiseForm.priority}
              onChange={(e) => setRaiseForm((prev) => ({ ...prev, priority: e.target.value }))}
              className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Issue Description</label>
            <textarea
              rows={4}
              value={raiseForm.issueDescription}
              onChange={(e) => setRaiseForm((prev) => ({ ...prev, issueDescription: e.target.value }))}
              placeholder="Describe the malfunction, damage, or issue in detail..."
              className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Photo of Issue (Optional)</label>
            <div className="mt-1 border-2 border-dashed border-slate-200 rounded-lg hover:border-primary-500 transition-colors p-4 flex flex-col items-center gap-2 cursor-pointer relative">
              <Upload className="w-6 h-6 text-slate-400" />
              <span className="text-xs text-slate-600 font-medium">
                {selectedPhoto ? selectedPhoto.name : 'Click to select photo'}
              </span>
              <span className="text-[10px] text-slate-400">PNG, JPG up to 10MB</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setSelectedPhoto(e.target.files[0])}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 mt-2">
            <button
              type="button"
              onClick={() => setIsRaiseModalOpen(false)}
              className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={raiseMutation.isPending || availableAssetsForBooking.length === 0}
              className="px-4 py-2 text-white text-xs font-semibold bg-primary-600 hover:bg-primary-700 disabled:bg-primary-400 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition"
            >
              {raiseMutation.isPending ? 'Submitting...' : 'Raise Request'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Technician Modal */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title="Assign Technician"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Technician Name</label>
            <input
              type="text"
              placeholder="e.g. John Doe, IT Support Partner"
              value={technicianName}
              onChange={(e) => setTechnicianName(e.target.value)}
              className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 mt-2">
            <button
              type="button"
              onClick={() => setIsAssignModalOpen(false)}
              className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={assignTechMutation.isPending}
              className="px-4 py-2 text-white text-xs font-semibold bg-primary-600 hover:bg-primary-700 disabled:bg-primary-400 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition"
            >
              Assign
            </button>
          </div>
        </form>
      </Modal>

      {/* Resolve Issue Modal */}
      <Modal
        isOpen={isResolveModalOpen}
        onClose={() => setIsResolveModalOpen(false)}
        title="Resolve Maintenance Request"
      >
        <form onSubmit={handleResolveSubmit} className="space-y-4">
          <div className="bg-emerald-50 border border-emerald-100 p-3.5 rounded-lg text-emerald-800 text-[11px] leading-relaxed">
            <p className="font-bold flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              Closing Request
            </p>
            <p className="mt-1">Confirming resolution will change the associated asset's status back to <strong>'available'</strong>.</p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Resolution Notes (Optional)</label>
            <textarea
              rows={3}
              placeholder="e.g. Cleansed dust filters, restarted system, or replaced broken adapter..."
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 mt-2">
            <button
              type="button"
              onClick={() => setIsResolveModalOpen(false)}
              className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={resolveMutation.isPending}
              className="px-4 py-2 text-white text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
            >
              Confirm Resolution
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
