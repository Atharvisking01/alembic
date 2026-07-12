import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  format, 
  startOfWeek, 
  addDays, 
  subDays, 
  isSameDay, 
  parseISO, 
  addWeeks, 
  subWeeks,
  differenceInMinutes,
  isWithinInterval,
  parse
} from 'date-fns';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus, X, AlertTriangle, Clock, MapPin, User, Tag } from 'lucide-react';
import api from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import StatusPill from '../components/StatusPill';
import Modal from '../components/Modal';

export default function Bookings() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const { addToast } = useToastStore();

  const [selectedAssetId, setSelectedAssetId] = useState(null);
  const [currentWeekStart, setCurrentWeekStart] = useState(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [conflictError, setConflictError] = useState('');

  // Form State
  const [bookingForm, setBookingForm] = useState({
    assetId: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    startTime: '09:00',
    endTime: '10:00',
    purpose: '',
  });

  // 1. Fetch all assets (then filter shared/bookable in memory)
  const { data: assets = [], isLoading: isLoadingAssets } = useQuery({
    queryKey: ['assets'],
    queryFn: async () => {
      const response = await api.get('/assets');
      return response.data;
    },
  });

  const bookableAssets = assets.filter((asset) => asset.is_bookable);

  // Set default asset once loaded
  React.useEffect(() => {
    if (bookableAssets.length > 0 && !selectedAssetId) {
      setSelectedAssetId(bookableAssets[0].id);
      setBookingForm((prev) => ({ ...prev, assetId: bookableAssets[0].id }));
    }
  }, [bookableAssets, selectedAssetId]);

  const selectedAsset = bookableAssets.find((a) => a.id === selectedAssetId);

  // 2. Fetch all bookings for the selected asset
  const { data: bookings = [], isLoading: isLoadingBookings, refetch: refetchBookings } = useQuery({
    queryKey: ['bookings', selectedAssetId],
    queryFn: async () => {
      if (!selectedAssetId) return [];
      const response = await api.get(`/bookings?asset_id=${selectedAssetId}`);
      return response.data;
    },
    enabled: !!selectedAssetId,
  });

  // 3. Mutation to create booking
  const createBookingMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await api.post('/bookings/', payload);
      return response.data;
    },
    onSuccess: () => {
      addToast('Booking successfully scheduled!', 'success');
      setIsBookingModalOpen(false);
      setConflictError('');
      refetchBookings();
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      // Reset form
      setBookingForm((prev) => ({
        ...prev,
        startTime: '09:00',
        endTime: '10:00',
        purpose: '',
      }));
    },
    onError: (error) => {
      if (error.response?.status === 409) {
        setConflictError(error.response.data.detail || 'Overlapping booking slot.');
      } else {
        addToast(error.response?.data?.detail || 'Failed to create booking', 'error');
      }
    },
  });

  // 4. Mutation to cancel booking
  const cancelBookingMutation = useMutation({
    mutationFn: async (bookingId) => {
      const response = await api.put(`/bookings/${bookingId}/cancel`);
      return response.data;
    },
    onSuccess: () => {
      addToast('Booking cancelled.', 'success');
      refetchBookings();
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
    onError: (error) => {
      addToast(error.response?.data?.detail || 'Failed to cancel booking', 'error');
    },
  });

  const handlePrevWeek = () => setCurrentWeekStart((prev) => subWeeks(prev, 1));
  const handleNextWeek = () => setCurrentWeekStart((prev) => addWeeks(prev, 1));
  const handleToday = () => setCurrentWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }));

  const daysOfWeek = Array.from({ length: 7 }, (_, i) => addDays(currentWeekStart, i));

  const handleBookingSubmit = (e) => {
    e.preventDefault();
    setConflictError('');

    const startDateTime = parse(`${bookingForm.date} ${bookingForm.startTime}`, 'yyyy-MM-dd HH:mm', new Date());
    const endDateTime = parse(`${bookingForm.date} ${bookingForm.endTime}`, 'yyyy-MM-dd HH:mm', new Date());

    if (startDateTime >= endDateTime) {
      setConflictError('Start time must be before end time.');
      return;
    }

    createBookingMutation.mutate({
      asset_id: parseInt(bookingForm.assetId),
      slot_start: startDateTime.toISOString(),
      slot_end: endDateTime.toISOString(),
      purpose: bookingForm.purpose,
    });
  };

  const handleCancelBooking = (bookingId) => {
    if (window.confirm('Are you sure you want to cancel this booking?')) {
      cancelBookingMutation.mutate(bookingId);
    }
  };

  const handleOpenBookingModal = (day = new Date()) => {
    setBookingForm((prev) => ({
      ...prev,
      assetId: selectedAssetId || '',
      date: format(day, 'yyyy-MM-dd'),
    }));
    setConflictError('');
    setIsBookingModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header Widget */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Resource Booking</h2>
          <p className="text-slate-500 text-xs mt-1">Reserve meeting rooms, testing devices, and shared workplace resources.</p>
        </div>
        <button
          onClick={() => handleOpenBookingModal()}
          className="flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold text-xs px-4 py-2.5 rounded-lg shadow-sm transition self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Booking
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left Pane - Bookable Resources List */}
        <div className="lg:col-span-1 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-semibold text-xs text-slate-400 uppercase tracking-wider">Bookable Resources</h3>
          {isLoadingAssets ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : bookableAssets.length === 0 ? (
            <div className="text-center py-6 text-slate-400 text-xs">
              No bookable resources registered.
            </div>
          ) : (
            <div className="space-y-2">
              {bookableAssets.map((asset) => {
                const isSelected = selectedAssetId === asset.id;
                return (
                  <button
                    key={asset.id}
                    onClick={() => {
                      setSelectedAssetId(asset.id);
                      setBookingForm((prev) => ({ ...prev, assetId: asset.id }));
                    }}
                    className={`w-full text-left p-3.5 rounded-lg border transition ${
                      isSelected
                        ? 'border-primary-500 bg-primary-50/30 text-primary-900 shadow-sm'
                        : 'border-slate-100 bg-slate-50/50 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className={`p-1.5 rounded-md ${isSelected ? 'bg-primary-100 text-primary-700' : 'bg-slate-200 text-slate-500'} shrink-0`}>
                        <Tag className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-xs truncate leading-snug">{asset.name}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5 font-mono">{asset.asset_tag}</p>
                        {asset.location && (
                          <div className="flex items-center gap-1 text-[10px] text-slate-500 mt-1">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span className="truncate">{asset.location}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Pane - Weekly Schedule Grid */}
        <div className="lg:col-span-3 space-y-6">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            {/* Calendar Week Nav */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4 mb-4">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-primary-600" />
                <h3 className="font-bold text-sm text-slate-900">
                  {format(currentWeekStart, 'MMMM yyyy')}
                </h3>
              </div>
              <div className="flex items-center gap-1.5 self-end sm:self-auto">
                <button
                  onClick={handlePrevWeek}
                  className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50 text-slate-600 transition"
                  title="Previous Week"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={handleToday}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-md text-xs font-semibold hover:bg-slate-50 text-slate-600 transition"
                >
                  Today
                </button>
                <button
                  onClick={handleNextWeek}
                  className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50 text-slate-600 transition"
                  title="Next Week"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Selected Resource Detail Header */}
            {selectedAsset && (
              <div className="bg-slate-50/80 border border-slate-100 p-3.5 rounded-lg mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-slate-800">Currently Viewing: {selectedAsset.name}</h4>
                  <p className="text-[10px] text-slate-500 mt-0.5">Tag: <span className="font-mono">{selectedAsset.asset_tag}</span> | Serial: <span className="font-mono">{selectedAsset.serial_number || 'N/A'}</span></p>
                </div>
                <div className="text-[10px] text-slate-500 font-medium bg-white px-2.5 py-1 rounded border border-slate-200/80 self-start sm:self-auto">
                  Type: {selectedAsset.category_name || 'Asset'}
                </div>
              </div>
            )}

            {/* Weekly Columns Grid */}
            {isLoadingBookings ? (
              <div className="grid grid-cols-7 gap-3 h-64">
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <div key={n} className="h-full bg-slate-50 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                {daysOfWeek.map((day, idx) => {
                  const dayBookings = bookings.filter((b) => {
                    if (!b.slot_start) return false;
                    return isSameDay(parseISO(b.slot_start), day) && b.status !== 'cancelled';
                  }).sort((a, b) => a.slot_start.localeCompare(b.slot_start));

                  const isToday = isSameDay(day, new Date());

                  return (
                    <div
                      key={idx}
                      className={`border rounded-lg p-3 min-h-[220px] flex flex-col transition ${
                        isToday ? 'border-primary-500 bg-primary-50/10' : 'border-slate-100 bg-white'
                      }`}
                    >
                      {/* Column Header */}
                      <div className="border-b border-slate-100 pb-2 mb-2 flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
                          {format(day, 'EEE')}
                        </span>
                        <span className={`text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full ${
                          isToday ? 'bg-primary-600 text-white font-bold' : 'text-slate-700'
                        }`}>
                          {format(day, 'd')}
                        </span>
                      </div>

                      {/* Column timeline bookings */}
                      <div className="flex-1 space-y-2 overflow-y-auto max-h-48">
                        {dayBookings.length === 0 ? (
                          <div className="h-full flex items-center justify-center py-8 text-center">
                            <button
                              onClick={() => handleOpenBookingModal(day)}
                              className="text-[10px] font-semibold text-slate-400 hover:text-primary-600 transition flex flex-col items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Book Slot</span>
                            </button>
                          </div>
                        ) : (
                          dayBookings.map((booking) => {
                            const startTime = format(parseISO(booking.slot_start), 'HH:mm');
                            const endTime = format(parseISO(booking.slot_end), 'HH:mm');
                            return (
                              <div
                                key={booking.id}
                                className="bg-slate-50 border border-slate-200/80 p-2 rounded text-[10px] text-slate-700 relative hover:border-slate-300 transition group"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-semibold text-slate-900 truncate">
                                    {booking.purpose || 'Reserved'}
                                  </span>
                                  {(currentUser?.role === 'admin' || currentUser?.role === 'asset_manager' || booking.booked_by === currentUser?.id) && (
                                    <button
                                      onClick={() => handleCancelBooking(booking.id)}
                                      className="text-slate-400 hover:text-rose-600 opacity-0 group-hover:opacity-100 transition absolute right-1 top-1 bg-slate-50 p-0.5 rounded shadow-sm border border-slate-100"
                                      title="Cancel Booking"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                <p className="text-slate-500 font-medium mt-0.5 flex items-center gap-1 font-mono">
                                  <Clock className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                                  {startTime} - {endTime}
                                </p>
                                <p className="text-[9px] text-slate-400 mt-0.5 truncate flex items-center gap-1">
                                  <User className="w-2.5 h-2.5 text-slate-300 shrink-0" />
                                  {booking.booker_name || `ID: ${booking.booked_by}`}
                                </p>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bookings List Table (My Bookings or All depending on role) */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-bold text-xs text-slate-400 uppercase tracking-wider">
              {currentUser?.role === 'admin' || currentUser?.role === 'asset_manager' ? 'All System Bookings' : 'My Bookings'}
            </h3>
            {isLoadingBookings ? (
              <div className="space-y-2">
                {[1, 2].map((n) => (
                  <div key={n} className="h-10 bg-slate-50 rounded animate-pulse" />
                ))}
              </div>
            ) : bookings.length === 0 ? (
              <div className="py-6 text-center text-slate-400 text-xs">
                No active bookings.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400 font-semibold">
                      <th className="py-3 px-2">Resource</th>
                      <th className="py-3 px-2">Booked By</th>
                      <th className="py-3 px-2">Slot (Date & Time)</th>
                      <th className="py-3 px-2">Purpose</th>
                      <th className="py-3 px-2">Status</th>
                      <th className="py-3 px-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map((booking) => {
                      const start = parseISO(booking.slot_start);
                      const end = parseISO(booking.slot_end);
                      const displayDate = format(start, 'MMM dd, yyyy');
                      const times = `${format(start, 'HH:mm')} — ${format(end, 'HH:mm')}`;
                      
                      const canCancel = 
                        booking.status !== 'cancelled' &&
                        (currentUser?.role === 'admin' || 
                         currentUser?.role === 'asset_manager' || 
                         booking.booked_by === currentUser?.id);

                      return (
                        <tr key={booking.id} className="hover:bg-slate-50/50 transition">
                          <td className="py-3 px-2 font-medium text-slate-800">
                            {selectedAsset?.name || 'Asset'}
                            <p className="text-[10px] text-slate-400 font-mono">{selectedAsset?.asset_tag}</p>
                          </td>
                          <td className="py-3 px-2 text-slate-600">{booking.booker_name || `ID: ${booking.booked_by}`}</td>
                          <td className="py-3 px-2 text-slate-600 font-mono">
                            {displayDate}
                            <p className="text-[10px] text-slate-400">{times}</p>
                          </td>
                          <td className="py-3 px-2 text-slate-500 max-w-[150px] truncate" title={booking.purpose}>
                            {booking.purpose || '—'}
                          </td>
                          <td className="py-3 px-2">
                            <StatusPill status={booking.status} />
                          </td>
                          <td className="py-3 px-2 text-right">
                            {canCancel ? (
                              <button
                                onClick={() => handleCancelBooking(booking.id)}
                                className="text-rose-600 hover:text-rose-700 font-semibold hover:underline"
                              >
                                Cancel
                              </button>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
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
      </div>

      {/* Booking Form Modal */}
      <Modal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        title="Schedule New Booking"
      >
        <form onSubmit={handleBookingSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Select Resource</label>
            <select
              value={bookingForm.assetId}
              onChange={(e) => setBookingForm((prev) => ({ ...prev, assetId: e.target.value }))}
              className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              required
            >
              <option value="" disabled>Choose a bookable resource...</option>
              {bookableAssets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.name} ({asset.asset_tag})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Booking Date</label>
              <input
                type="date"
                value={bookingForm.date}
                onChange={(e) => setBookingForm((prev) => ({ ...prev, date: e.target.value }))}
                className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
                required
              />
            </div>
            <div className="col-span-1">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Start Time</label>
              <input
                type="time"
                value={bookingForm.startTime}
                onChange={(e) => setBookingForm((prev) => ({ ...prev, startTime: e.target.value }))}
                className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
                required
              />
            </div>
            <div className="col-span-1">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">End Time</label>
              <input
                type="time"
                value={bookingForm.endTime}
                onChange={(e) => setBookingForm((prev) => ({ ...prev, endTime: e.target.value }))}
                className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Purpose</label>
            <textarea
              rows={3}
              value={bookingForm.purpose}
              onChange={(e) => setBookingForm((prev) => ({ ...prev, purpose: e.target.value }))}
              placeholder="Provide a reason or purpose for this booking request..."
              className="py-2.5 px-3 w-full text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 transition text-slate-900 bg-white"
              required
            />
          </div>

          {/* Inline Conflict Alerts */}
          {conflictError && (
            <div className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 p-3.5 rounded-lg text-rose-800 text-[11px] font-medium leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <div>
                <p className="font-bold">Booking Conflict Detected</p>
                <p className="mt-0.5">{conflictError}</p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 mt-2">
            <button
              type="button"
              onClick={() => setIsBookingModalOpen(false)}
              className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createBookingMutation.isPending}
              className="px-4 py-2 text-white text-xs font-semibold bg-primary-600 hover:bg-primary-700 disabled:bg-primary-400 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition flex items-center gap-1.5"
            >
              {createBookingMutation.isPending ? 'Confirming...' : 'Confirm Reservation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
