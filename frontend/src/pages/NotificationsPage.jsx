import React, { useState } from 'react';
import { Bell, Check, Eye, Trash2, MailOpen, AlertCircle, Info, Calendar, ShieldCheck, Wrench } from 'lucide-react';
import { useNotificationStore } from '../store/notificationStore';
import StatusPill from '../components/StatusPill';

export default function NotificationsPage() {
  const { notifications, unreadCount, markAsRead, markAllAsRead, fetchNotifications } = useNotificationStore();
  
  // Filter state: 'all' | 'unread' | 'read'
  const [filter, setFilter] = useState('all');

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'booking_confirmed':
        return <Calendar className="w-4 h-4 text-emerald-600" />;
      case 'maintenance_approved':
      case 'maintenance_resolved':
        return <Wrench className="w-4 h-4 text-emerald-650" />;
      case 'audit_assigned':
        return <ShieldCheck className="w-4 h-4 text-indigo-600" />;
      default:
        return <Info className="w-4 h-4 text-blue-600" />;
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'unread') return !n.is_read;
    if (filter === 'read') return n.is_read;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header Widget */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Notifications Center</h2>
          <p className="text-slate-500 text-xs mt-1">Review activity notifications, status alerts, and assignments related to your assets.</p>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={markAllAsRead}
            className="flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white font-semibold text-xs px-4 py-2.5 rounded-lg shadow-sm transition self-start sm:self-auto"
          >
            <Check className="w-4 h-4" />
            Mark All as Read
          </button>
        )}
      </div>

      {/* Filter Tabs & Content */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Tabs Bar */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/20">
          <div className="flex items-center gap-1.5">
            {['all', 'unread', 'read'].map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition capitalize ${
                  filter === tab
                    ? 'bg-primary-50 text-primary-700 border border-primary-200/50'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <button
            onClick={fetchNotifications}
            className="text-[10px] font-bold text-slate-400 hover:text-slate-600 flex items-center gap-1"
          >
            Refresh
          </button>
        </div>

        {/* Notifications List */}
        <div className="divide-y divide-slate-100">
          {filteredNotifications.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs">
              No notifications to display in this category.
            </div>
          ) : (
            filteredNotifications.map((noti) => (
              <div
                key={noti.id}
                className={`p-4 flex items-start gap-4 transition-colors ${
                  noti.is_read ? 'bg-white' : 'bg-slate-50/40'
                }`}
              >
                {/* Icon Circle */}
                <div className={`p-2.5 rounded-lg shrink-0 ${
                  noti.is_read ? 'bg-slate-150 text-slate-400' : 'bg-primary-50/60'
                }`}>
                  {getNotificationIcon(noti.type)}
                </div>

                {/* Message Body */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-xs text-slate-700 leading-relaxed ${noti.is_read ? '' : 'font-semibold text-slate-900'}`}>
                      {noti.message}
                    </p>
                    {!noti.is_read && (
                      <span className="shrink-0 w-2 h-2 rounded-full bg-primary-600 mt-1.5" />
                    )}
                  </div>
                  
                  <div className="flex items-center gap-2 mt-2 text-[10px] text-slate-400">
                    <span>{new Date(noti.created_at).toLocaleString()}</span>
                    <span>•</span>
                    <span className="font-mono">ID: #{noti.id}</span>
                  </div>
                </div>

                {/* Row Actions */}
                {!noti.is_read && (
                  <button
                    onClick={() => markAsRead(noti.id)}
                    className="p-1 text-slate-400 hover:text-primary-650 rounded hover:bg-slate-100 transition shrink-0"
                    title="Mark read"
                  >
                    <MailOpen className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
