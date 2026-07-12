import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import StatusPill from '../components/StatusPill';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Search,
  Filter,
  Grid,
  List as ListIcon,
  Plus,
  QrCode,
  Tag,
  MapPin,
  UploadCloud,
  FileText,
  Info,
} from 'lucide-react';

const assetSchema = z.object({
  name: z.string().min(2, 'Asset name is required'),
  category_id: z.string().min(1, 'Category is required'),
  serial_number: z.string().min(1, 'Serial number is required'),
  acquisition_date: z.string().min(1, 'Acquisition date is required'),
  acquisition_cost: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Must be a valid decimal amount'),
  condition: z.enum(['new', 'good', 'fair', 'poor']),
  location: z.string().min(1, 'Location is required'),
  is_bookable: z.boolean(),
});

export default function AssetRegistry() {
  const user = useAuthStore((state) => state.user);
  const addToast = useToastStore((state) => state.addToast);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState('table'); // 'table' | 'grid'
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterLocation, setFilterLocation] = useState('');

  // Check if register=true in URL to open modal immediately (e.g. from Quick Actions)
  useEffect(() => {
    if (searchParams.get('register') === 'true') {
      setRegisterModalOpen(true);
      // Clean up search param
      setSearchParams({});
    }
  }, [searchParams]);

  // --- 1. Queries ---
  
  // Fetch Categories
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const response = await api.get('/asset-categories/');
      return response.data;
    },
  });

  // Fetch Assets with active filters
  const { data: assets = [], isLoading } = useQuery({
    queryKey: ['assets', searchQuery, filterCategory, filterStatus, filterLocation],
    queryFn: async () => {
      const params = {};
      if (searchQuery) params.search = searchQuery;
      if (filterCategory) params.category = parseInt(filterCategory);
      if (filterStatus) params.status = filterStatus;
      if (filterLocation) params.location = filterLocation;
      
      const response = await api.get('/assets/', { params });
      return response.data;
    },
  });

  // --- 2. Mutations ---
  const registerAssetMutation = useMutation({
    mutationFn: async (data) => {
      // 1. Create Asset
      const createResponse = await api.post('/assets/', {
        name: data.name,
        category_id: parseInt(data.category_id),
        serial_number: data.serial_number,
        acquisition_date: data.acquisition_date,
        acquisition_cost: parseFloat(data.acquisition_cost),
        condition: data.condition,
        location: data.location,
        is_bookable: data.is_bookable,
      });

      const newAsset = createResponse.data;

      // 2. Upload Photo if selected
      if (photoFile && newAsset.id) {
        const formData = new FormData();
        formData.append('file', photoFile);
        await api.post(`/assets/${newAsset.id}/photo`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      return newAsset;
    },
    onSuccess: (newAsset) => {
      addToast(`Asset registered successfully as tag ${newAsset.asset_tag}`, 'success');
      setRegisterModalOpen(false);
      setPhotoFile(null);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to register asset', 'error');
    },
  });

  // --- 3. Form Setup ---
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset: resetForm,
  } = useForm({
    resolver: zodResolver(assetSchema),
    defaultValues: { is_bookable: false, condition: 'new' },
  });

  const onSubmit = (data) => {
    registerAssetMutation.mutate(data);
  };

  // --- 4. Table Columns config ---
  const columns = [
    {
      key: 'photo_url',
      label: 'Photo',
      sortable: false,
      render: (row) => (
        <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center">
          {row.photo_url ? (
            <img src={`http://localhost:8000${row.photo_url}`} alt={row.name} className="w-full h-full object-cover" />
          ) : (
            <Tag className="w-4 h-4 text-slate-400" />
          )}
        </div>
      ),
    },
    {
      key: 'asset_tag',
      label: 'Asset Tag',
      sortable: true,
      render: (row) => (
        <span className="font-mono font-bold text-slate-700">{row.asset_tag}</span>
      ),
    },
    { key: 'name', label: 'Name', sortable: true },
    { key: 'category_name', label: 'Category', sortable: true },
    {
      key: 'location',
      label: 'Location',
      sortable: true,
      render: (row) => (
        <span className="flex items-center gap-1">
          <MapPin className="w-3.5 h-3.5 text-slate-400" /> {row.location}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => <StatusPill status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Details',
      sortable: false,
      numeric: true,
      render: (row) => (
        <button
          onClick={() => navigate(`/assets/${row.id}`)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-primary-600 hover:bg-primary-50 rounded-lg border border-primary-100 transition"
        >
          <Info className="w-3.5 h-3.5" /> View
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header with Register Button */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Asset Directory</h2>
          <p className="text-xs text-slate-400 mt-1">Directory of all physical and bookable assets</p>
        </div>
        
        {['admin', 'asset_manager'].includes(user?.role) && (
          <button
            onClick={() => setRegisterModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm transition"
          >
            <Plus className="w-4 h-4" /> Register Asset
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {/* Search */}
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Search Tag/Name</label>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Tag, Name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 w-full text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
          </div>
        </div>

        {/* Category */}
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Category</label>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="py-1.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Status */}
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Status</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="py-1.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
          >
            <option value="">All Statuses</option>
            <option value="available">Available</option>
            <option value="allocated">Allocated</option>
            <option value="reserved">Reserved</option>
            <option value="under_maintenance">Under Maintenance</option>
            <option value="lost">Lost</option>
            <option value="retired">Retired</option>
          </select>
        </div>

        {/* View Mode & Location */}
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">View Mode</label>
          <div className="flex gap-2">
            <button
              onClick={() => setViewMode('table')}
              className={`flex-1 flex justify-center items-center py-1.5 border rounded-lg transition ${
                viewMode === 'table' ? 'bg-primary-50 border-primary-200 text-primary-600' : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-600'
              }`}
            >
              <ListIcon className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`flex-1 flex justify-center items-center py-1.5 border rounded-lg transition ${
                viewMode === 'grid' ? 'bg-primary-50 border-primary-200 text-primary-600' : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-600'
              }`}
            >
              <Grid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Directory Content */}
      {viewMode === 'table' ? (
        <DataTable
          columns={columns}
          data={assets}
          searchPlaceholder="Filter listed assets..."
        />
      ) : (
        // Grid Card View
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {assets.map((asset) => (
            <div
              key={asset.id}
              onClick={() => navigate(`/assets/${asset.id}`)}
              className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden hover:shadow-md transition cursor-pointer flex flex-col group"
            >
              {/* Card Image */}
              <div className="h-44 bg-slate-50 border-b border-slate-100 flex items-center justify-center relative overflow-hidden">
                {asset.photo_url ? (
                  <img
                    src={`http://localhost:8000${asset.photo_url}`}
                    alt={asset.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                ) : (
                  <Tag className="w-12 h-12 text-slate-300" />
                )}
                <div className="absolute top-3 right-3">
                  <StatusPill status={asset.status} />
                </div>
              </div>

              {/* Card Content */}
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <span className="font-mono text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    {asset.asset_tag}
                  </span>
                  <h4 className="text-sm font-semibold text-slate-800 mt-0.5 line-clamp-1">{asset.name}</h4>
                  <p className="text-[11px] text-slate-400 mt-1 block">{asset.category_name}</p>
                </div>
                
                <div className="flex items-center justify-between border-t border-slate-100 pt-3 mt-4 text-xs text-slate-500">
                  <span className="flex items-center gap-1 truncate">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {asset.location}
                  </span>
                  <span className="font-semibold text-primary-600 hover:underline shrink-0 flex items-center gap-0.5">
                    View Info
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* --- Register Asset Modal --- */}
      <Modal
        isOpen={registerModalOpen}
        onClose={() => setRegisterModalOpen(false)}
        title="Register New Asset"
        size="lg"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Asset Name</label>
              <input
                type="text"
                placeholder="e.g. MacBook Pro"
                {...register('name')}
                className="py-2 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              />
              {errors.name && (
                <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Category</label>
              <select
                {...register('category_id')}
                className="py-2.5 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              >
                <option value="">-- Choose Category --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.category_id && (
                <p className="mt-1 text-xs text-rose-600">{errors.category_id.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Serial Number</label>
              <input
                type="text"
                placeholder="e.g. C02X89..."
                {...register('serial_number')}
                className="py-2 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              />
              {errors.serial_number && (
                <p className="mt-1 text-xs text-rose-600">{errors.serial_number.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Acquisition Location</label>
              <input
                type="text"
                placeholder="e.g. San Francisco Office"
                {...register('location')}
                className="py-2 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              />
              {errors.location && (
                <p className="mt-1 text-xs text-rose-600">{errors.location.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Acquisition Cost ($)</label>
              <input
                type="text"
                placeholder="e.g. 1499.00"
                {...register('acquisition_cost')}
                className="py-2 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white font-mono"
              />
              {errors.acquisition_cost && (
                <p className="mt-1 text-xs text-rose-600">{errors.acquisition_cost.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Acquisition Date</label>
              <input
                type="date"
                {...register('acquisition_date')}
                className="py-2 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white font-mono"
              />
              {errors.acquisition_date && (
                <p className="mt-1 text-xs text-rose-600">{errors.acquisition_date.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Condition</label>
              <select
                {...register('condition')}
                className="py-2.5 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              >
                <option value="new">New</option>
                <option value="good">Good</option>
                <option value="fair">Fair</option>
                <option value="poor">Poor</option>
              </select>
              {errors.condition && (
                <p className="mt-1 text-xs text-rose-600">{errors.condition.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            {/* File upload photo */}
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Upload Photo</label>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 px-3 py-2 border border-dashed border-slate-300 hover:border-primary-500 hover:bg-slate-50 rounded-lg cursor-pointer text-xs text-slate-600 transition">
                  <UploadCloud className="w-4 h-4 text-slate-400" />
                  <span>Choose file...</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setPhotoFile(e.target.files[0])}
                    className="sr-only"
                  />
                </label>
                <span className="text-[10px] text-slate-400 truncate max-w-[150px]">
                  {photoFile ? photoFile.name : 'No file chosen'}
                </span>
              </div>
            </div>

            {/* Toggle is_bookable */}
            <div>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-500 uppercase mt-4 select-none">
                <input
                  type="checkbox"
                  {...register('is_bookable')}
                  className="w-4 h-4 text-primary-600 focus:ring-primary-500 border-slate-300 rounded"
                />
                <span>Shared / Bookable Resource</span>
              </label>
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <button
              type="button"
              onClick={() => setRegisterModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={registerAssetMutation.isPending}
              className="px-4 py-2 text-white text-xs font-semibold bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition animate-pulse-once"
            >
              Register Asset
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
