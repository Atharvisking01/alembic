import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import api from '../services/api';
import StatusPill from '../components/StatusPill';
import SkeletonCard from '../components/SkeletonCard';
import EmptyState from '../components/EmptyState';
import {
  Tag,
  MapPin,
  Calendar,
  DollarSign,
  HeartPulse,
  BookOpen,
  ArrowLeft,
  User,
  History,
  Wrench,
  FileText,
  Building,
  Upload,
} from 'lucide-react';

export default function AssetDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const addToast = useToastStore((state) => state.addToast);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'allocations' | 'maintenance' | 'documents'
  const [docFile, setDocFile] = useState(null);

  // --- 1. Fetch Asset Detail (Real joined query GET /assets/:id) ---
  const { data: asset, isLoading, error } = useQuery({
    queryKey: ['asset-detail', id],
    queryFn: async () => {
      const response = await api.get(`/assets/${id}`);
      return response.data;
    },
  });

  // --- 2. Upload Document Attachment ---
  const uploadDocMutation = useMutation({
    mutationFn: async (file) => {
      const formData = new FormData();
      formData.append('file', file);
      
      // Send file to asset document endpoint
      // Note: we can upload files to uploads folder and update the asset list
      const uploadResp = await api.post(`/assets/${id}/photo`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return uploadResp.data;
    },
    onSuccess: (updatedAsset) => {
      addToast('Document uploaded successfully', 'success');
      setDocFile(null);
      queryClient.invalidateQueries({ queryKey: ['asset-detail', id] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to upload document', 'error');
    },
  });

  const handleDocUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      uploadDocMutation.mutate(file);
    }
  };

  if (isLoading) {
    return <SkeletonCard type="card" count={1} />;
  }

  if (error || !asset) {
    return (
      <EmptyState
        icon={Tag}
        title="Asset Not Found"
        description="The requested asset does not exist or has been deleted."
        actionText="Back to Registry"
        onAction={() => navigate('/assets')}
      />
    );
  }

  // Formatting currency
  const formatCost = (val) => {
    if (val === null || val === undefined) return 'N/A';
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);
  };

  // QR Code generator API URL
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=AF-${asset.asset_tag}`;

  return (
    <div className="space-y-6 font-sans">
      {/* Back navigation */}
      <button
        onClick={() => navigate('/assets')}
        className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 transition"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Registry
      </button>

      {/* Header Info Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-col md:flex-row justify-between gap-6 items-start">
        {/* Photo, Tag, Name */}
        <div className="flex flex-col sm:flex-row gap-5 items-start sm:items-center">
          <div className="w-24 h-24 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0 flex items-center justify-center">
            {asset.photo_url ? (
              <img
                src={`http://localhost:8000${asset.photo_url}`}
                alt={asset.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <Tag className="w-10 h-10 text-slate-300" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-xs bg-slate-100 border border-slate-200 text-slate-600 px-2 py-0.5 rounded">
                {asset.asset_tag}
              </span>
              <StatusPill status={asset.status} />
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-2">{asset.name}</h2>
            <p className="text-xs text-slate-400 mt-1">{asset.category_name}</p>
          </div>
        </div>

        {/* QR Code Container */}
        <div className="flex items-center gap-3 self-center md:self-auto border border-slate-100 bg-slate-50/50 p-2.5 rounded-lg">
          <div className="w-16 h-16 bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0">
            <img src={qrCodeUrl} alt={`QR for ${asset.asset_tag}`} className="w-full h-full" />
          </div>
          <div className="text-left">
            <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Asset QR Code</h5>
            <p className="text-[10px] text-slate-500 mt-1 leading-normal max-w-[120px]">
              Scan to view or audit asset verification details.
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-3 px-4 text-xs font-semibold border-b-2 transition ${
            activeTab === 'overview'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          Overview
        </button>
        <button
          onClick={() => setActiveTab('allocations')}
          className={`pb-3 px-4 text-xs font-semibold border-b-2 transition ${
            activeTab === 'allocations'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          Allocation History ({asset.allocation_history?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('maintenance')}
          className={`pb-3 px-4 text-xs font-semibold border-b-2 transition ${
            activeTab === 'maintenance'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          Maintenance History ({asset.maintenance_history?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('documents')}
          className={`pb-3 px-4 text-xs font-semibold border-b-2 transition ${
            activeTab === 'documents'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          Documents
        </button>
      </div>

      {/* Tab Panels */}

      {/* OVERVIEW PANEL */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Details Column */}
          <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-semibold text-slate-800">Asset Parameters</h3>
            <div className="grid grid-cols-2 gap-y-4 gap-x-6 pt-2">
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Serial Number</span>
                <span className="text-sm font-mono text-slate-700 mt-0.5 block">{asset.serial_number || 'N/A'}</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Location</span>
                <span className="text-sm text-slate-700 mt-0.5 block flex items-center gap-1">
                  <MapPin className="w-4 h-4 text-slate-400" /> {asset.location || 'N/A'}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Acquisition Date</span>
                <span className="text-sm text-slate-700 mt-0.5 block flex items-center gap-1">
                  <Calendar className="w-4 h-4 text-slate-400" /> {asset.acquisition_date || 'N/A'}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Acquisition Cost</span>
                <span className="text-sm text-slate-700 mt-0.5 block font-mono flex items-center gap-0.5">
                  <DollarSign className="w-3.5 h-3.5 text-slate-400" /> {formatCost(asset.acquisition_cost)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Condition</span>
                <span className="text-sm text-slate-700 mt-0.5 block capitalize flex items-center gap-1">
                  <HeartPulse className="w-4 h-4 text-slate-400" /> {asset.condition || 'N/A'}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Bookable Resource</span>
                <span className="text-sm text-slate-700 mt-0.5 block flex items-center gap-1">
                  <BookOpen className="w-4 h-4 text-slate-400" /> {asset.is_bookable ? 'Yes' : 'No'}
                </span>
              </div>
            </div>
          </div>

          {/* Allocation Info Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">Current Custody</h3>
              <p className="text-[10px] text-slate-400 mt-1">Details of current user holding custody</p>
            </div>

            {asset.current_allocation ? (
              <div className="space-y-4 py-4 flex-1 mt-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary-50 text-primary-700 border border-primary-100 flex items-center justify-center font-bold">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-800">{asset.current_allocation.employee_name}</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">Holder Employee ID: #{asset.current_allocation.employee_id}</p>
                  </div>
                </div>
                <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-semibold flex items-center gap-1">
                      <Building className="w-3.5 h-3.5" /> Department ID:
                    </span>
                    <span>#{asset.current_allocation.department_id || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-semibold flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> Allocated On:
                    </span>
                    <span className="font-mono">{asset.current_allocation.allocated_at ? asset.current_allocation.allocated_at.split(' ')[0] : 'N/A'}</span>
                  </div>
                  {asset.current_allocation.expected_return_date && (
                    <div className="flex justify-between">
                      <span className="text-slate-400 font-semibold flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" /> Expected Return:
                      </span>
                      <span className="font-mono font-semibold text-slate-800">{asset.current_allocation.expected_return_date}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center py-6 mt-4">
                <p className="text-slate-400 text-xs text-center leading-relaxed">
                  This asset is currently in storage.
                  <br />
                  <span className="font-semibold text-primary-600">Available for allocation.</span>
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ALLOCATION HISTORY PANEL */}
      {activeTab === 'allocations' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50">
            <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <History className="w-5 h-5 text-slate-400" /> Custody Handover Log
            </h3>
          </div>

          <div className="overflow-x-auto">
            {asset.allocation_history && asset.allocation_history.length > 0 ? (
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold text-xs">
                  <tr>
                    <th className="py-2.5 px-4">Allocation ID</th>
                    <th className="py-2.5 px-4">Employee ID</th>
                    <th className="py-2.5 px-4">Allocated Date</th>
                    <th className="py-2.5 px-4">Returned Date</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {asset.allocation_history.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/50 transition">
                      <td className="py-3 px-4 font-mono font-bold text-slate-500">#0{h.id}</td>
                      <td className="py-3 px-4 font-mono">#{h.employee_id}</td>
                      <td className="py-3 px-4 text-slate-600 font-mono">{h.allocated_at ? h.allocated_at.split(' ')[0] : 'N/A'}</td>
                      <td className="py-3 px-4 text-slate-600 font-mono">{h.returned_at ? h.returned_at.split(' ')[0] : <span className="text-slate-400">Ongoing</span>}</td>
                      <td className="py-3 px-4">
                        <StatusPill status={h.is_active ? 'active' : 'completed'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-12">
                <EmptyState
                  icon={History}
                  title="No allocation log"
                  description="This asset has never been allocated to anyone."
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* MAINTENANCE HISTORY PANEL */}
      {activeTab === 'maintenance' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50">
            <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Wrench className="w-5 h-5 text-slate-400" /> Maintenance & Repairs Log
            </h3>
          </div>

          <div className="overflow-x-auto">
            {asset.maintenance_history && asset.maintenance_history.length > 0 ? (
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold text-xs">
                  <tr>
                    <th className="py-2.5 px-4">Issue Description</th>
                    <th className="py-2.5 px-4">Priority</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Raised On</th>
                    <th className="py-2.5 px-4">Resolved On</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {asset.maintenance_history.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/50 transition">
                      <td className="py-3 px-4 text-slate-800 font-medium max-w-xs truncate">{m.issue_description}</td>
                      <td className="py-3 px-4 capitalize font-semibold text-slate-600">{m.priority}</td>
                      <td className="py-3 px-4">
                        <StatusPill status={m.status} />
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-xs">{m.created_at ? m.created_at.split(' ')[0] : 'N/A'}</td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-xs">{m.resolved_at ? m.resolved_at.split(' ')[0] : <span className="text-slate-400">-</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-12">
                <EmptyState
                  icon={Wrench}
                  title="No maintenance log"
                  description="This asset has never required maintenance."
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* DOCUMENTS PANEL */}
      {activeTab === 'documents' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Documents list */}
          <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-800 mb-4">Uploaded Files & Documents</h3>
            
            {asset.documents && asset.documents.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {asset.documents.map((doc, idx) => (
                  <div key={idx} className="flex items-center gap-3 p-3 border border-slate-200 rounded-xl bg-slate-50 hover:bg-slate-100 transition group relative">
                    <FileText className="w-8 h-8 text-primary-600 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-slate-800 truncate">{doc.name || `Document ${idx+1}`}</span>
                      <a
                        href={`http://localhost:8000${doc.url}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[10px] text-primary-600 font-semibold hover:underline block mt-0.5"
                      >
                        Download Document
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={FileText}
                title="No documents uploaded"
                description="No warranty papers, user guides, or purchase slips uploaded."
              />
            )}
          </div>

          {/* Upload Box */}
          {['admin', 'asset_manager'].includes(user?.role) && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-col justify-between h-56">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Attach Document</h3>
                <p className="text-xs text-slate-400 mt-1">Upload user manual or invoice files</p>
              </div>

              <div className="mt-4 flex-1 flex flex-col justify-end">
                <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 hover:border-primary-500 rounded-xl cursor-pointer hover:bg-slate-50 transition text-center select-none">
                  <Upload className="w-6 h-6 text-slate-400 mb-1" />
                  <span className="text-xs font-semibold text-slate-600">Click to upload</span>
                  <span className="text-[9px] text-slate-400 mt-0.5">PDF, DOCX, PNG (Max 5MB)</span>
                  <input
                    type="file"
                    onChange={handleDocUpload}
                    className="sr-only"
                    disabled={uploadDocMutation.isPending}
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
