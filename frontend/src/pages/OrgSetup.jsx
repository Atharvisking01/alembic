import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import api from '../services/api';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import StatusPill from '../components/StatusPill';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2, ShieldAlert, Settings, UserCheck, Power, Building, FolderTree, Users } from 'lucide-react';

// --- Zod Schemas ---
const departmentSchema = z.object({
  name: z.string().min(2, 'Department name must be at least 2 characters'),
  parent_department_id: z.string().optional(),
  status: z.enum(['active', 'inactive']),
});

const categorySchema = z.object({
  name: z.string().min(2, 'Category name must be at least 2 characters'),
  custom_fields: z.array(z.object({
    name: z.string().min(1, 'Field name is required'),
    type: z.enum(['text', 'number', 'date', 'boolean']),
  })),
});

export default function OrgSetup() {
  const user = useAuthStore((state) => state.user);
  const addToast = useToastStore((state) => state.addToast);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('departments'); // 'departments' | 'categories' | 'employees'
  
  // Modals
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);

  // Directory Filters
  const [filterDept, setFilterDept] = useState('');
  const [filterRole, setFilterRole] = useState('');

  // --- 1. Queries ---
  
  // Fetch Departments
  const { data: departments = [], isLoading: deptsLoading } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => {
      const response = await api.get('/departments/');
      return response.data;
    },
  });

  // Fetch Categories
  const { data: categories = [], isLoading: catsLoading } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const response = await api.get('/asset-categories/');
      return response.data;
    },
  });

  // Fetch Employees
  const { data: employees = [], isLoading: empsLoading } = useQuery({
    queryKey: ['employees'],
    queryFn: async () => {
      const response = await api.get('/employees/');
      return response.data;
    },
  });

  // Fetch Assets (to compute category asset count)
  const { data: assets = [] } = useQuery({
    queryKey: ['assets'],
    queryFn: async () => {
      const response = await api.get('/assets/');
      return response.data;
    },
  });

  // --- 2. Mutations ---

  // Create Department
  const createDeptMutation = useMutation({
    mutationFn: async (payload) => {
      return api.post('/departments/', {
        name: payload.name,
        parent_department_id: payload.parent_department_id ? parseInt(payload.parent_department_id) : null,
        status: payload.status,
      });
    },
    onSuccess: () => {
      addToast('Department created successfully', 'success');
      setDeptModalOpen(false);
      resetDeptForm();
      queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to create department', 'error');
    },
  });

  // Create Category
  const createCategoryMutation = useMutation({
    mutationFn: async (payload) => {
      // Convert custom fields array to dynamic JSONB format
      const fieldsMap = {};
      payload.custom_fields.forEach((f) => {
        fieldsMap[f.name.toLowerCase().replace(/\s+/g, '_')] = f.type;
      });

      return api.post('/asset-categories/', {
        name: payload.name,
        custom_fields: fieldsMap,
      });
    },
    onSuccess: () => {
      addToast('Asset category created successfully', 'success');
      setCatModalOpen(false);
      resetCatForm();
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to create category', 'error');
    },
  });

  // Promote Role Mutation
  const promoteRoleMutation = useMutation({
    mutationFn: async ({ employeeId, role }) => {
      return api.put(`/employees/${employeeId}/role`, { role });
    },
    onSuccess: () => {
      addToast('Employee role updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to update role', 'error');
    },
  });

  // Assign Dept Head Mutation
  const assignDeptHeadMutation = useMutation({
    mutationFn: async ({ departmentId, employeeId }) => {
      return api.put(`/departments/${departmentId}`, { head_employee_id: employeeId });
    },
    onSuccess: () => {
      addToast('Promoted to Department Head successfully', 'success');
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to set department head', 'error');
    },
  });

  // Toggle Employee Status
  const toggleStatusMutation = useMutation({
    mutationFn: async ({ employeeId, status }) => {
      return api.put(`/employees/${employeeId}/status`, { status });
    },
    onSuccess: () => {
      addToast('Employee status updated', 'success');
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (err) => {
      addToast(err.response?.data?.detail || 'Failed to update status', 'error');
    },
  });

  // --- 3. Form Hooks ---
  const {
    register: registerDept,
    handleSubmit: handleDeptSubmit,
    formState: { errors: deptErrors },
    reset: resetDeptForm,
  } = useForm({
    resolver: zodResolver(departmentSchema),
    defaultValues: { status: 'active' },
  });

  const {
    register: registerCat,
    control: controlCat,
    handleSubmit: handleCatSubmit,
    formState: { errors: catErrors },
    reset: resetCatForm,
  } = useForm({
    resolver: zodResolver(categorySchema),
    defaultValues: { custom_fields: [] },
  });

  const { fields: customFields, append: appendField, remove: removeField } = useFieldArray({
    control: controlCat,
    name: 'custom_fields',
  });

  const onDeptSubmit = (data) => {
    createDeptMutation.mutate(data);
  };

  const onCatSubmit = (data) => {
    createCategoryMutation.mutate(data);
  };

  // --- 4. Role Action Triggers ---
  const handlePromoteToHead = (emp) => {
    if (!emp.department_id) {
      addToast('Assign a department to the employee first before promoting them to Department Head.', 'warning');
      return;
    }
    // Step 1: Promote to department_head role
    promoteRoleMutation.mutateAsync({ employeeId: emp.id, role: 'department_head' })
      .then(() => {
        // Step 2: Assign as head of their department
        assignDeptHeadMutation.mutate({ departmentId: emp.department_id, employeeId: emp.id });
      });
  };

  const handlePromoteToManager = (emp) => {
    promoteRoleMutation.mutate({ employeeId: emp.id, role: 'asset_manager' });
  };

  const handleToggleActive = (emp) => {
    if (emp.id === user.id) {
      addToast('You cannot deactivate your own account.', 'warning');
      return;
    }
    const newStatus = emp.status === 'active' ? 'inactive' : 'active';
    toggleStatusMutation.mutate({ employeeId: emp.id, status: newStatus });
  };

  // --- 5. Data Computation for Tables ---
  
  // Category Asset Count Map
  const categoryCounts = React.useMemo(() => {
    const counts = {};
    assets.forEach((a) => {
      counts[a.category_id] = (counts[a.category_id] || 0) + 1;
    });
    return counts;
  }, [assets]);

  // filtered Employees list
  const filteredEmployees = React.useMemo(() => {
    return employees.filter((emp) => {
      const matchDept = !filterDept || emp.department_id === parseInt(filterDept);
      const matchRole = !filterRole || emp.role === filterRole;
      return matchDept && matchRole;
    });
  }, [employees, filterDept, filterRole]);

  // --- 6. Table Columns ---

  // Departments Columns
  const deptColumns = [
    { key: 'name', label: 'Department Name', sortable: true },
    {
      key: 'head_employee_id',
      label: 'Department Head',
      sortable: false,
      render: (row) => {
        const head = employees.find((e) => e.id === row.head_employee_id);
        return head ? head.name : <span className="text-slate-400 font-normal">Unassigned</span>;
      },
    },
    {
      key: 'parent_department_id',
      label: 'Parent Department',
      sortable: false,
      render: (row) => {
        const parent = departments.find((d) => d.id === row.parent_department_id);
        return parent ? parent.name : <span className="text-slate-400 font-normal">None</span>;
      },
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => <StatusPill status={row.status} />,
    },
  ];

  // Categories Columns
  const catColumns = [
    { key: 'name', label: 'Category Name', sortable: true },
    {
      key: 'id',
      label: '# of Assets',
      numeric: true,
      sortable: false,
      render: (row) => categoryCounts[row.id] || 0,
    },
    {
      key: 'custom_fields',
      label: 'Custom Fields Schema',
      sortable: false,
      render: (row) => {
        const fields = row.custom_fields || {};
        const entries = Object.entries(fields);
        if (entries.length === 0) return <span className="text-slate-400 font-normal">None</span>;
        return (
          <div className="flex flex-wrap gap-1">
            {entries.map(([name, type]) => (
              <span key={name} className="text-[10px] font-semibold bg-slate-100 border border-slate-200 text-slate-600 px-2 py-0.5 rounded">
                {name}: <span className="text-primary-600 font-mono">{type}</span>
              </span>
            ))}
          </div>
        );
      },
    },
  ];

  // Employees Columns
  const empColumns = [
    { key: 'name', label: 'Name', sortable: true },
    { key: 'email', label: 'Email', sortable: true },
    {
      key: 'department_id',
      label: 'Department',
      sortable: true,
      render: (row) => {
        const dept = departments.find((d) => d.id === row.department_id);
        return dept ? dept.name : <span className="text-slate-400 font-normal">Unassigned</span>;
      },
    },
    {
      key: 'role',
      label: 'Role',
      sortable: true,
      render: (row) => (
        <span className="capitalize font-semibold text-xs text-slate-700">
          {row.role.replace('_', ' ')}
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
      label: 'Actions',
      sortable: false,
      numeric: true,
      render: (row) => (
        <div className="flex justify-end gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
          {row.role !== 'department_head' && row.role !== 'admin' && (
            <button
              onClick={() => handlePromoteToHead(row)}
              className="p-1.5 text-primary-600 hover:bg-primary-50 rounded border border-primary-100 transition"
              title="Promote to Dept Head"
            >
              <UserCheck className="w-4 h-4" />
            </button>
          )}
          {row.role !== 'asset_manager' && row.role !== 'admin' && (
            <button
              onClick={() => handlePromoteToManager(row)}
              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded border border-blue-100 transition"
              title="Promote to Asset Manager"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
          {row.id !== user?.id && (
            <button
              onClick={() => handleToggleActive(row)}
              className={`p-1.5 rounded border transition ${
                row.status === 'active'
                  ? 'text-rose-600 border-rose-100 hover:bg-rose-50'
                  : 'text-emerald-600 border-emerald-100 hover:bg-emerald-50'
              }`}
              title={row.status === 'active' ? 'Deactivate Account' : 'Activate Account'}
            >
              <Power className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Tabs Row */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab('departments')}
          className={`flex items-center gap-2 pb-3 px-4 text-sm font-semibold border-b-2 text-center transition ${
            activeTab === 'departments'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <Building className="w-4 h-4" /> Departments
        </button>
        <button
          onClick={() => setActiveTab('categories')}
          className={`flex items-center gap-2 pb-3 px-4 text-sm font-semibold border-b-2 text-center transition ${
            activeTab === 'categories'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <FolderTree className="w-4 h-4" /> Asset Categories
        </button>
        <button
          onClick={() => setActiveTab('employees')}
          className={`flex items-center gap-2 pb-3 px-4 text-sm font-semibold border-b-2 text-center transition ${
            activeTab === 'employees'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <Users className="w-4 h-4" /> Employee Directory
        </button>
      </div>

      {/* Tab Contents */}
      
      {/* DEPARTMENTS TAB */}
      {activeTab === 'departments' && (
        <div className="h-full flex flex-col">
          <DataTable
            columns={deptColumns}
            data={departments}
            searchPlaceholder="Search departments..."
            actions={
              <button
                onClick={() => setDeptModalOpen(true)}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm transition"
              >
                <Plus className="w-4 h-4" /> New Department
              </button>
            }
          />
        </div>
      )}

      {/* CATEGORIES TAB */}
      {activeTab === 'categories' && (
        <div className="h-full flex flex-col">
          <DataTable
            columns={catColumns}
            data={categories}
            searchPlaceholder="Search categories..."
            actions={
              <button
                onClick={() => setCatModalOpen(true)}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm transition"
              >
                <Plus className="w-4 h-4" /> New Category
              </button>
            }
          />
        </div>
      )}

      {/* EMPLOYEES TAB */}
      {activeTab === 'employees' && (
        <div className="space-y-4">
          {/* Custom Filters for Directory */}
          <div className="flex gap-4 p-4 border border-slate-200 bg-white rounded-xl shadow-xs">
            <div className="w-full sm:max-w-xs">
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Department</label>
              <select
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
                className="py-1.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-full sm:max-w-xs">
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Role</label>
              <select
                value={filterRole}
                onChange={(e) => setFilterRole(e.target.value)}
                className="py-1.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
              >
                <option value="">All Roles</option>
                <option value="employee">Employee</option>
                <option value="department_head">Department Head</option>
                <option value="asset_manager">Asset Manager</option>
                <option value="admin">Administrator</option>
              </select>
            </div>
          </div>

          <DataTable
            columns={empColumns}
            data={filteredEmployees}
            searchPlaceholder="Search employees by name/email..."
          />
        </div>
      )}

      {/* --- Modals --- */}

      {/* Create Department Modal */}
      <Modal
        isOpen={deptModalOpen}
        onClose={() => setDeptModalOpen(false)}
        title="Create Department"
      >
        <form onSubmit={handleDeptSubmit(onDeptSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Department Name</label>
            <input
              type="text"
              placeholder="e.g. Engineering"
              {...registerDept('name')}
              className="py-2 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            />
            {deptErrors.name && (
              <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" /> {deptErrors.name.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Parent Department</label>
            <select
              {...registerDept('parent_department_id')}
              className="py-2.5 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            >
              <option value="">None (Top Level)</option>
              {departments.filter(d => d.status === 'active').map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Status</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-1.5 cursor-pointer text-sm font-semibold">
                <input
                  type="radio"
                  value="active"
                  {...registerDept('status')}
                  className="w-4 h-4 text-primary-600 focus:ring-primary-500 border-slate-300"
                />
                Active
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer text-sm font-semibold">
                <input
                  type="radio"
                  value="inactive"
                  {...registerDept('status')}
                  className="w-4 h-4 text-primary-600 focus:ring-primary-500 border-slate-300"
                />
                Inactive
              </label>
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <button
              type="button"
              onClick={() => setDeptModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createDeptMutation.isPending}
              className="px-4 py-2 text-white text-xs font-semibold bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition"
            >
              Create Department
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Category Modal */}
      <Modal
        isOpen={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Create Asset Category"
        size="lg"
      >
        <form onSubmit={handleCatSubmit(onCatSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Category Name</label>
            <input
              type="text"
              placeholder="e.g. Laptops"
              {...registerCat('name')}
              className="py-2 px-3 w-full text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
            />
            {catErrors.name && (
              <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" /> {catErrors.name.message}
              </p>
            )}
          </div>

          {/* Dynamic Custom Fields Schema Builder */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="block text-xs font-semibold text-slate-500 uppercase">Custom Fields Schema</label>
              <button
                type="button"
                onClick={() => appendField({ name: '', type: 'text' })}
                className="flex items-center gap-1 text-[10px] font-bold text-primary-600 hover:text-primary-700 border border-primary-200 hover:bg-primary-50 px-2 py-1 rounded"
              >
                <Plus className="w-3 h-3" /> Add Field
              </button>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto border border-slate-100 p-2.5 rounded-lg bg-slate-50/50">
              {customFields.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">No custom fields added yet.</p>
              ) : (
                customFields.map((field, index) => (
                  <div key={field.id} className="flex gap-2 items-center">
                    <input
                      type="text"
                      placeholder="e.g. Warranty Period"
                      {...registerCat(`custom_fields.${index}.name`)}
                      className="py-1.5 px-2.5 flex-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 text-slate-900 bg-white"
                    />
                    <select
                      {...registerCat(`custom_fields.${index}.type`)}
                      className="py-1.5 px-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 text-slate-900 bg-white shrink-0"
                    >
                      <option value="text">Text</option>
                      <option value="number">Number</option>
                      <option value="date">Date</option>
                      <option value="boolean">Boolean</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeField(index)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
            {catErrors.custom_fields && (
              <p className="mt-1 text-xs text-rose-600">Please fill all custom fields.</p>
            )}
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createCategoryMutation.isPending}
              className="px-4 py-2 text-white text-xs font-semibold bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition"
            >
              Create Category
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
