import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useUiStore } from '../store/uiStore';
import { useNotificationStore } from '../store/notificationStore';
import {
  LayoutDashboard,
  Building2,
  Package,
  ArrowLeftRight,
  Calendar,
  Wrench,
  ClipboardCheck,
  BarChart3,
  Bell,
  LogOut,
  User as UserIcon,
  Menu,
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle,
  History,
} from 'lucide-react';

export default function Layout({ children }) {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  
  const notifications = useNotificationStore((state) => state.notifications);
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const startPolling = useNotificationStore((state) => state.startPolling);
  const stopPolling = useNotificationStore((state) => state.stopPolling);
  const markAsRead = useNotificationStore((state) => state.markAsRead);
  const markAllAsRead = useNotificationStore((state) => state.markAllAsRead);

  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const userMenuRef = useRef(null);
  const bellRef = useRef(null);

  // Start notification polling on mount, stop on unmount
  useEffect(() => {
    if (user) {
      startPolling();
    }
    return () => stopPolling();
  }, [user, startPolling, stopPolling]);

  // Click outside to close menus
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(event.target)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'asset_manager', 'department_head', 'employee'] },
    { to: '/org-setup', label: 'Org Setup', icon: Building2, roles: ['admin'] },
    { to: '/assets', label: 'Asset Registry', icon: Package, roles: ['admin', 'asset_manager', 'department_head', 'employee'] },
    { to: '/allocations', label: 'Allocation & Transfer', icon: ArrowLeftRight, roles: ['admin', 'asset_manager', 'department_head', 'employee'] },
    { to: '/bookings', label: 'Resource Booking', icon: Calendar, roles: ['admin', 'asset_manager', 'department_head', 'employee'] },
    { to: '/maintenance', label: 'Maintenance', icon: Wrench, roles: ['admin', 'asset_manager', 'department_head', 'employee'] },
    { to: '/audit', label: 'Asset Audit', icon: ClipboardCheck, roles: ['admin', 'asset_manager', 'department_head', 'employee'] }, // Gated per-cycle but link is visible
    { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, roles: ['admin', 'asset_manager', 'department_head', 'employee'] },
    { to: '/notifications', label: 'Notifications', icon: Bell, roles: ['admin', 'asset_manager', 'department_head', 'employee'] },
    { to: '/activity-log', label: 'Activity Log', icon: History, roles: ['admin'] },
  ];

  // Helper to format role names
  const formatRole = (r) => {
    if (!r) return '';
    return r.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  const visibleNavItems = navItems.filter(item => item.roles.includes(user?.role));

  // Get current page title
  const currentTitle = navItems.find((item) => item.to === location.pathname)?.label || 'AssetFlow ONE';

  return (
    <div className="flex min-h-screen bg-slate-50 font-sans text-slate-800">
      {/* Sidebar */}
      <aside
        className={`bg-white border-r border-slate-200 flex flex-col transition-all duration-200 z-30 shrink-0 ${
          sidebarOpen ? 'w-64' : 'w-20'
        }`}
      >
        {/* Brand / Logo */}
        <div className="h-16 border-b border-slate-200 flex items-center justify-between px-5 bg-slate-50/20">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="bg-primary-600 text-white p-2 rounded-lg shrink-0">
              <Package className="w-5 h-5" />
            </div>
            {sidebarOpen && (
              <span className="font-bold text-lg tracking-tight whitespace-nowrap">
                AssetFlow <span className="text-primary-600 font-bold">ONE</span>
              </span>
            )}
          </div>
          {sidebarOpen && (
            <button
              onClick={toggleSidebar}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition hidden md:block"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const IconComponent = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? 'bg-primary-50 text-primary-600'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                  }`
                }
              >
                <IconComponent className="w-5 h-5 shrink-0" />
                {sidebarOpen && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* Sidebar Collapse Toggle (When Collapsed) */}
        {!sidebarOpen && (
          <div className="p-3 border-t border-slate-200 flex justify-center">
            <button
              onClick={toggleSidebar}
              className="p-2 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 z-20">
          <div className="flex items-center gap-4">
            <button
              onClick={toggleSidebar}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-50 focus:outline-none md:hidden"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-semibold text-slate-900 hidden sm:block">
              {currentTitle}
            </h1>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-4">
            {/* Global Search Bar Placeholder */}
            <div className="relative max-w-xs w-48 sm:w-64 hidden sm:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search resources..."
                disabled
                className="pl-9 pr-3 py-1.5 w-full text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-400 cursor-not-allowed"
              />
            </div>

            {/* Notification Bell Dropdown */}
            <div className="relative" ref={bellRef}>
              <button
                onClick={() => setBellOpen(!bellOpen)}
                aria-label="Notifications"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-50 relative transition focus:outline-none"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 bg-rose-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center border border-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Bell Menu Dropdown */}
              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-40 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Recent Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllAsRead}
                        className="text-[10px] font-bold text-primary-600 hover:text-primary-700 transition"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length > 0 ? (
                      notifications.slice(0, 5).map((noti) => (
                        <div
                          key={noti.id}
                          className={`p-3.5 flex items-start gap-2.5 transition-colors ${
                            noti.is_read ? 'bg-white' : 'bg-slate-50/60'
                          }`}
                        >
                          <div className="flex-1 text-xs text-slate-600">
                            <p className={`${noti.is_read ? '' : 'font-semibold text-slate-800'}`}>
                              {noti.message}
                            </p>
                            <span className="text-[10px] text-slate-400 mt-1 block">
                              {new Date(noti.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          {!noti.is_read && (
                            <button
                              onClick={() => markAsRead(noti.id)}
                              title="Mark read"
                              className="text-slate-400 hover:text-primary-600 transition"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="py-8 text-center text-xs text-slate-400">
                        No notifications
                      </div>
                    )}
                  </div>

                  <Link
                    to="/notifications"
                    onClick={() => setBellOpen(false)}
                    className="block text-center py-2.5 text-[11px] font-semibold text-primary-600 border-t border-slate-100 bg-slate-50/30 hover:bg-slate-50 hover:text-primary-700 transition"
                  >
                    View All Notifications
                  </Link>
                </div>
              )}
            </div>

            {/* User Dropdown Profile Menu */}
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2.5 focus:outline-none p-1 rounded-lg hover:bg-slate-50 transition"
              >
                <div className="w-8 h-8 rounded-lg bg-primary-100 text-primary-700 flex items-center justify-center font-bold text-sm shrink-0 border border-primary-200">
                  {user?.name?.charAt(0).toUpperCase() || 'U'}
                </div>
                <div className="text-left hidden lg:block">
                  <p className="text-xs font-semibold text-slate-900 leading-none">
                    {user?.name || 'User'}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5 leading-none">
                    {formatRole(user?.role)}
                  </p>
                </div>
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-40 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="p-4 border-b border-slate-200 bg-slate-50/40">
                    <p className="text-xs font-semibold text-slate-800 truncate">{user?.name}</p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">{user?.email}</p>
                    <span className="inline-block mt-2 text-[9px] font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded-full border border-primary-100 uppercase">
                      {formatRole(user?.role)}
                    </span>
                  </div>

                  <div className="py-1">
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Content View Container */}
        <main className="flex-1 overflow-y-auto p-6 md:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
