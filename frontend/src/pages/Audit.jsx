import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Check, X, ShieldAlert, AlertTriangle, FileText, ClipboardCheck, ClipboardList, RefreshCw, BarChart2, MessageSquare } from 'lucide-react';
import api from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import StatusPill from '../components/StatusPill';
import Modal from '../components/Modal';

export default function Audit() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const { addToast } = useToastStore();

  const isStaff = currentUser?.role === 'admin' || currentUser?.role === 'asset_manager';

  // Tabs: 'cycles' | 'checklist'
  const [activeTab, setActiveTab] = useState('cycles');
  const [selectedCycleId, setSelectedCycleId] = useState(null);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);

  // Create Cycle Form State
  const [cycleForm, setCycleForm] = useState({
    scopeDepartmentId: '',
    scopeLocation: '',
    startDate: '',
    endDate: '',
    auditorIds: [],
  });

  // Checklist Note State
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [itemNoteText, setItemNoteText] = useState('');

  // 1. Fetch Audit Cycles
  const { data: cycles = [], isLoading: isLoadingCycles } = useQuery({
    queryKey: ['audit-cycles'],
    queryFn: async () => {
      const response = await api.get('/audit-cycles/');
      return response.data;
    },
  });

  // 2. Fetch Departments (for scoping)
  const { data: departments = [] } = useQuery({
    queryKey: ['departments-audit'],
    queryFn: async () => {
      const response = await api.get('/departments');
      return response.data;
    },
    enabled: isCreateModalOpen,
  });

  // 3. Fetch Employees (for auditor selection)
  const { data: employees = [] } = useQuery({
    queryKey: ['employees-audit'],
    queryFn: async () => {
      const response = await api.get('/employees');
      return response.data;
    },
    enabled: isCreateModalOpen,
  });

  // 4. Fetch Selected Cycle Items
  const { data: auditItems = [], isLoading: isLoadingItems, refetch: refetchItems } = useQuery({
    queryKey: ['audit-items', selectedCycleId],
    queryFn: async () => {
      if (!selectedCycleId) return [];
      const response = await api.get(`/audit-cycles/${selectedCycleId}/items`);
      return response.data;
    },
    enabled: !!selectedCycleId,
  });

  const selectedCycle = cycles.find((c) => c.id === selectedCycleId);

  // Mutations
  const createCycleMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post('/audit-cycles/', {
        scope_department_id: payload.scopeDepartmentId ? parseInt(payload.scopeDepartmentId) : null,
        scope_location: payload.scopeLocation || null,
        start_date: payload.startDate || null,
        end_date: payload.endDate || null,
      });
      return { cycle: response.data, auditorIds: payload.auditorIds };
    },
    onSuccess: async ({ cycle, auditorIds }) => {
      // Assign auditors if selected
      if (auditorIds.length > 0) {
        try {
          await api.post(`/audit-cycles/${cycle.id}/auditors`, {
            auditor_ids: auditorIds.map((id) => parseInt(id)),
          });
        } catch (auditorErr) {
          addToast('Audit cycle created but auditor assignment failed.', 'warning');
        }
      }
      addToast('Audit cycle created and checklist items generated.', 'success');
      setIsCreateModalOpen(false);
      setCycleForm({ scopeDepartmentId: '', scopeLocation: '', startDate: '', endDate: '', auditorIds: [] });
      queryClient.invalidateQueries({ queryKey: ['audit-cycles'] });
    },
    onError: (error) => {
      addToast(error.response?.data?.detail || 'Failed to create audit cycle', 'error');
    },
  });

  const updateItemMutation = useMutation({
    mutationFn: async ({ itemId, result, note }) => {
      const response = await api.put(`/audit-cycles/items/${itemId}`, { result, note });
      return response.data;
    },
    onSuccess: () => {
      addToast('Item status updated.', 'success');
      refetchItems();
    },
    onError: (error) => {
      addToast(error.response?.data?.detail || 'Failed to update item', 'error');
    },
  });

  const closeCycleMutation = useMutation({
    mutationFn: async (id) => {
      const response = await api.post(`/audit-cycles/${id}/close`);
      return response.data;
    },
    onSuccess: (data) => {
      addToast('Audit cycle closed permanently. Discrepancies committed.', 'success');
      setIsCloseModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['audit-cycles'] });
      refetchItems();
    },
    onError: (error) => {
      addToast(error.response?.data?.detail || 'Failed to close audit cycle', 'error');
    },
  });

  // Calculate stats client side
  const totalItemsCount = auditItems.length;
  const verifiedCount = auditItems.filter((i) => i.result === 'verified').length;
  const missingCount = auditItems.filter((i) => i.result === 'missing').length;
  const damagedCount = auditItems.filter((i) => i.result === 'damaged').length;
  const pendingCount = auditItems.filter((i) => i.result === 'pending').length;
  const progressPercent = totalItemsCount > 0 ? Math.round(((totalItemsCount - pendingCount) / totalItemsCount) * 100) : 0;

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!cycleForm.scopeDepartmentId && !cycleForm.scopeLocation) {
      addToast('Please provide at least a department or location scope.', 'error');
      return;
    }
    createCycleMutation.mutate(cycleForm);
  };

  const handleAuditorCheckboxChange = (e) => {
    const { value, checked } = e.target;
    setCycleForm((prev) => {
      const ids = checked
        ? [...prev.auditorIds, value]
        : prev.auditorIds.filter((id) => id !== value);
      return { ...prev, auditorIds: ids };
    });
  };

  const handleOpenNoteModal = (item) => {
    setSelectedItemId(item.id);
    setItemNoteText(item.note || '');
    setIsNoteModalOpen(true);
  };

  const handleSaveNoteSubmit = (e) => {
    e.preventDefault();
    const currentItem = auditItems.find((i) => i.id === selectedItemId);
    updateItemMutation.mutate({
      itemId: selectedItemId,
      result: currentItem.result || 'pending',
      note: itemNoteText,
    });
    setIsNoteModalOpen(false);
  };

  const handleSelectCycleToChecklist = (cycleId) => {
    setSelectedCycleId(cycleId);
    setActiveTab('checklist');
  };

  return (
    <div className="space-y-6">
      {/* Header Widget */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Asset Audit</h2>
          <p className="text-slate-500 text-xs mt-1">Conduct cyclical compliance audits. Verify physical assets, flag missing items, and commit discrepancy logs.</p>
        </div>
        {isStaff && (
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white font-semibold text-xs px-4 py-2.5 rounded-lg shadow-sm transition self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Create Audit Cycle
          </button>
        )}
      </div>

      {/* Tabs Menu */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('cycles')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition ${
            activeTab === 'cycles'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          Audit Cycles
        </button>
        <button
          onClick={() => {
            if (selectedCycleId) {
              setActiveTab('checklist');
            } else {
              addToast('Select an audit cycle first', 'info');
            }
          }}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition ${
            !selectedCycleId ? 'opacity-40 cursor-not-allowed text-slate-400' : ''
          } ${
            activeTab === 'checklist'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
          disabled={!selectedCycleId}
        >
          <ClipboardCheck className="w-4 h-4" />
          Active Checklist {selectedCycleId ? `(#${selectedCycleId})` : ''}
        </button>
      </div>

      {/* Tab Contents */}
      {activeTab === 'cycles' ? (
        // Tab A - Cycles List
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {isLoadingCycles ? (
            <div className="p-6 space-y-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 bg-slate-50 rounded animate-pulse" />
              ))}
            </div>
          ) : cycles.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs">
              No audit cycles scheduled.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 font-semibold bg-slate-50/50">
                    <th className="py-3 px-4">Cycle ID</th>
                    <th className="py-3 px-4">Department Scope</th>
                    <th className="py-3 px-4">Location Scope</th>
                    <th className="py-3 px-4">Duration</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cycles.map((cycle) => (
                    <tr
                      key={cycle.id}
                      className="hover:bg-slate-50/50 transition cursor-pointer"
                      onClick={() => handleSelectCycleToChecklist(cycle.id)}
                    >
                      <td className="py-3.5 px-4 font-bold text-slate-850">#{cycle.id}</td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {cycle.scope_department_id ? `Dept ID: ${cycle.scope_department_id}` : 'All Departments'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{cycle.scope_location || 'All Locations'}</td>
                      <td className="py-3.5 px-4 text-slate-500 font-mono">
                        {cycle.start_date && cycle.end_date 
                          ? `${cycle.start_date} to ${cycle.end_date}` 
                          : 'Ongoing'}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusPill status={cycle.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectCycleToChecklist(cycle.id);
                          }}
                          className="text-primary-600 hover:text-primary-700 font-semibold hover:underline"
                        >
                          View Checklist
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        // Tab B - Active Checklist View
        <div className="space-y-6">
          {/* Cycle Detail Summary Widget */}
          {selectedCycle && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="md:col-span-2 space-y-2">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-800 text-sm">Cycle Scope Summary</h3>
                  <StatusPill status={selectedCycle.status} />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                  <p>Department ID: <span className="font-semibold text-slate-800">{selectedCycle.scope_department_id || 'Global'}</span></p>
                  <p>Location: <span className="font-semibold text-slate-800">{selectedCycle.scope_location || 'Global'}</span></p>
                  <p>Start Date: <span className="font-semibold text-slate-800">{selectedCycle.start_date || 'N/A'}</span></p>
                  <p>End Date: <span className="font-semibold text-slate-800">{selectedCycle.end_date || 'N/A'}</span></p>
                </div>
              </div>

              {/* Progress Bar Widget */}
              <div className="flex flex-col justify-center space-y-1 bg-slate-50 p-4 rounded-xl border border-slate-100">
                <div className="flex justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <span>Verification Progress</span>
                  <span>{progressPercent}%</span>
                </div>
                <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                  <div 
                    className="bg-primary-600 h-full rounded-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-1 font-mono">{totalItemsCount - pendingCount} / {totalItemsCount} verified</p>
              </div>

              {/* Actions Box */}
              <div className="flex items-center justify-end">
                {isStaff && selectedCycle.status !== 'closed' && (
                  <button
                    onClick={() => setIsCloseModalOpen(true)}
                    className="w-full flex items-center justify-center gap-1 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs px-4 py-2.5 rounded-lg shadow-sm transition"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    Close Cycle & Lock
                  </button>
                )}
                {selectedCycle.status === 'closed' && (
                  <div className="w-full bg-slate-100 border border-slate-200 text-slate-500 text-xs font-semibold px-4 py-2.5 rounded-lg text-center font-mono">
                    Cycle Closed & Locked
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Checklist Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            {isLoadingItems ? (
              <div className="p-6 space-y-4">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-12 bg-slate-50 rounded animate-pulse" />
                ))}
              </div>
            ) : auditItems.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                No items generated for this audit cycle.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-400 font-semibold bg-slate-50/50">
                      <th className="py-3 px-4">Asset Tag</th>
                      <th className="py-3 px-4">Asset Name</th>
                      <th className="py-3 px-4">Audited Result</th>
                      <th className="py-3 px-4">Comments/Notes</th>
                      <th className="py-3 px-4 text-right">Row Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditItems.map((item) => {
                      const isClosed = selectedCycle?.status === 'closed';
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/50 transition">
                          <td className="py-3 px-4 font-mono font-bold text-slate-800">{item.asset_tag}</td>
                          <td className="py-3 px-4 font-medium text-slate-700">{item.asset_name}</td>
                          <td className="py-3 px-4">
                            <StatusPill status={item.result} />
                          </td>
                          <td className="py-3 px-4 text-slate-500 max-w-xs truncate" title={item.note}>
                            {item.note || <span className="text-slate-300">—</span>}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Notes Button */}
                              <button
                                onClick={() => handleOpenNoteModal(item)}
                                className="p-1.5 text-slate-400 hover:text-primary-600 transition"
                                title="Add comment"
                              >
                                <MessageSquare className="w-4 h-4" />
                              </button>

                              {/* State Marks */}
                              {!isClosed ? (
                                <>
                                  <button
                                    onClick={() => updateItemMutation.mutate({ itemId: item.id, result: 'verified', note: item.note })}
                                    className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-semibold px-2 py-1 rounded"
                                  >
                                    Verify
                                  </button>
                                  <button
                                    onClick={() => updateItemMutation.mutate({ itemId: item.id, result: 'damaged', note: item.note })}
                                    className="bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-[10px] font-semibold px-2 py-1 rounded"
                                  >
                                    Damage
                                  </button>
                                  <button
                                    onClick={() => updateItemMutation.mutate({ itemId: item.id, result: 'missing', note: item.note })}
                                    className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-semibold px-2 py-1 rounded"
                                  >
                                    Miss
                                  </button>
                                </>
                              ) : (
                                <span className="text-slate-400 text-[10px] font-mono select-none">LOCKED</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Cycle Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create New Audit Cycle"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="bg-slate-50 border border-slate-100 p-3.5 rounded-lg text-slate-500 text-[11px] leading-relaxed">
            Specify a department scope, location scope, or both. Assets matching the scope will be automatically added to the checklist.
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Department Scope</label>
              <select
                value={cycleForm.scopeDepartmentId}
                onChange={(e) => setCycleForm((prev) => ({ ...prev, scopeDepartmentId: e.target.value }))}
                className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              >
                <option value="">All Departments (Global)</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Location Scope</label>
              <input
                type="text"
                placeholder="e.g. Server Room B, Level 4"
                value={cycleForm.scopeLocation}
                onChange={(e) => setCycleForm((prev) => ({ ...prev, scopeLocation: e.target.value }))}
                className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Start Date</label>
              <input
                type="date"
                value={cycleForm.startDate}
                onChange={(e) => setCycleForm((prev) => ({ ...prev, startDate: e.target.value }))}
                className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">End Date</label>
              <input
                type="date"
                value={cycleForm.endDate}
                onChange={(e) => setCycleForm((prev) => ({ ...prev, endDate: e.target.value }))}
                className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              />
            </div>
          </div>

          {/* Auditors Multi Select */}
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Assign Auditor(s)</label>
            <div className="border border-slate-200 rounded-lg max-h-36 overflow-y-auto p-3.5 space-y-2 bg-white">
              {employees.map((emp) => (
                <label key={emp.id} className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    value={emp.id}
                    checked={cycleForm.auditorIds.includes(String(emp.id))}
                    onChange={handleAuditorCheckboxChange}
                    className="rounded border-slate-350 focus:ring-primary-500 text-primary-655"
                  />
                  <span>{emp.name} <span className="text-[10px] text-slate-400">({emp.email})</span></span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 mt-2">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createCycleMutation.isPending}
              className="px-4 py-2 text-white text-xs font-semibold bg-primary-600 hover:bg-primary-700 disabled:bg-primary-400 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition"
            >
              {createCycleMutation.isPending ? 'Generating...' : 'Initiate Cycle'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Note Form Modal */}
      <Modal
        isOpen={isNoteModalOpen}
        onClose={() => setIsNoteModalOpen(false)}
        title="Add Checklist Note"
      >
        <form onSubmit={handleSaveNoteSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Checklist Note</label>
            <textarea
              rows={3}
              placeholder="e.g. Asset verified in good condition, missing adapter, or minor scratches..."
              value={itemNoteText}
              onChange={(e) => setItemNoteText(e.target.value)}
              className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 mt-2">
            <button
              type="button"
              onClick={() => setIsNoteModalOpen(false)}
              className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-white text-xs font-semibold bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition"
            >
              Save Note
            </button>
          </div>
        </form>
      </Modal>

      {/* Close Cycle Confirmation Drawer */}
      <Modal
        isOpen={isCloseModalOpen}
        onClose={() => setIsCloseModalOpen(false)}
        title="Audit Discrepancy Summary"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 p-3.5 rounded-lg text-rose-800 text-[11px] leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            <div>
              <p className="font-bold">Permanent Audit Lock</p>
              <p className="mt-0.5">Closing an audit cycle is **irreversible**. All assets marked **missing** will automatically be marked as **lost** in the asset database.</p>
            </div>
          </div>

          {/* Breakdown Stats */}
          <div className="border border-slate-200 rounded-xl bg-white overflow-hidden divide-y divide-slate-100 text-xs">
            <div className="p-3 bg-slate-50 flex items-center justify-between font-bold text-slate-700">
              <span>Metric</span>
              <span>Count</span>
            </div>
            <div className="p-3 flex items-center justify-between">
              <span className="text-slate-500">Verified Assets</span>
              <span className="font-bold text-emerald-600">{verifiedCount}</span>
            </div>
            <div className="p-3 flex items-center justify-between">
              <span className="text-slate-500">Damaged Assets</span>
              <span className="font-bold text-amber-600">{damagedCount}</span>
            </div>
            <div className="p-3 flex items-center justify-between">
              <span className="text-slate-500 text-rose-600 font-semibold">Missing Assets (Marked Lost)</span>
              <span className="font-bold text-rose-600">{missingCount}</span>
            </div>
            <div className="p-3 flex items-center justify-between">
              <span className="text-slate-500">Pending Review</span>
              <span className="font-bold text-slate-600">{pendingCount}</span>
            </div>
            <div className="p-3 flex items-center justify-between font-bold text-slate-800">
              <span>Total Checked</span>
              <span>{totalItemsCount - pendingCount} / {totalItemsCount}</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 mt-2">
            <button
              onClick={() => setIsCloseModalOpen(false)}
              className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-lg transition"
            >
              Abort Close
            </button>
            <button
              onClick={() => closeCycleMutation.mutate(selectedCycle.id)}
              disabled={closeCycleMutation.isPending}
              className="px-4 py-2 text-white text-xs font-semibold bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-rose-500 transition"
            >
              {closeCycleMutation.isPending ? 'Closing...' : 'Confirm Permanent Lock'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
