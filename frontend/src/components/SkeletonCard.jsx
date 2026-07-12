import React from 'react';

/**
 * SkeletonCard Component
 * Loading skeleton representation of a card or list row.
 * 
 * @param {string} [type="card"] - Layout style ('card', 'row', 'table')
 * @param {number} [count=1] - Number of skeleton instances to render
 */
export default function SkeletonCard({ type = 'card', count = 1 }) {
  const renderItem = (index) => {
    if (type === 'row') {
      return (
        <div key={index} className="bg-white p-4 border border-slate-200 rounded-xl flex items-center justify-between gap-4 animate-pulse">
          <div className="flex items-center gap-3 w-1/3">
            <div className="w-10 h-10 bg-slate-200 rounded-lg shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-slate-200 rounded w-3/4" />
              <div className="h-3 bg-slate-200 rounded w-1/2" />
            </div>
          </div>
          <div className="h-4 bg-slate-200 rounded w-1/5" />
          <div className="h-6 bg-slate-200 rounded-full w-16" />
        </div>
      );
    }

    if (type === 'table') {
      return (
        <div key={index} className="w-full space-y-4 animate-pulse">
          <div className="flex gap-4 border-b border-slate-100 pb-3">
            <div className="h-4 bg-slate-200 rounded flex-1" />
            <div className="h-4 bg-slate-200 rounded flex-1" />
            <div className="h-4 bg-slate-200 rounded flex-1" />
            <div className="h-4 bg-slate-200 rounded flex-1" />
          </div>
        </div>
      );
    }

    // Default 'card' style
    return (
      <div key={index} className="bg-white p-5 border border-slate-200 rounded-xl space-y-4 animate-pulse shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-slate-200 rounded-lg shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3 bg-slate-200 rounded w-1/3" />
            <div className="h-5 bg-slate-200 rounded w-2/3" />
          </div>
        </div>
        <div className="space-y-2 pt-2">
          <div className="h-3 bg-slate-200 rounded w-full" />
          <div className="h-3 bg-slate-200 rounded w-5/6" />
        </div>
      </div>
    );
  };

  return (
    <div role="status" aria-busy="true" aria-label="Loading" className={`grid gap-4 ${type === 'card' ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1'}`}>
      {Array.from({ length: count }).map((_, idx) => renderItem(idx))}
    </div>
  );
}
