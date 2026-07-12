import React from 'react';

/**
 * KpiCard Component
 * Displays a single metric value, title, and descriptive icon.
 * 
 * @param {string} title - The title/label of the metric
 * @param {string|number} value - The main metric value
 * @param {React.ComponentType} icon - Lucide Icon component
 * @param {string} [description] - Small description text
 * @param {string} [color="slate"] - Tailwind color theme ('primary', 'slate', 'emerald', 'amber', 'rose', 'blue')
 * @param {function} [onClick] - If provided, makes the card clickable with hover effects
 */
export default function KpiCard({
  title,
  value,
  icon: Icon,
  description,
  color = 'slate',
  onClick,
}) {
  const colorClasses = {
    primary: 'bg-primary-50 text-primary-600 border-primary-100',
    slate: 'bg-slate-50 text-slate-600 border-slate-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    rose: 'bg-rose-50 text-rose-600 border-rose-100',
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
  };

  const ringColorClasses = {
    primary: 'focus-visible:ring-primary-500',
    slate: 'focus-visible:ring-slate-500',
    emerald: 'focus-visible:ring-emerald-500',
    amber: 'focus-visible:ring-amber-500',
    rose: 'focus-visible:ring-rose-500',
    blue: 'focus-visible:ring-blue-500',
  };

  const isClickable = typeof onClick === 'function';

  return (
    <div
      onClick={onClick}
      onKeyDown={isClickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(e); } } : undefined}
      tabIndex={isClickable ? 0 : -1}
      role={isClickable ? 'button' : undefined}
      className={`bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-start gap-4 transition-all duration-150 ${
        isClickable 
          ? 'cursor-pointer hover:shadow-md hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ' + ringColorClasses[color]
          : ''
      }`}
    >
      <div className={`p-3 rounded-lg border ${colorClasses[color]} flex items-center justify-center shrink-0`}>
        {Icon && <Icon className="w-5 h-5" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wider truncate">
          {title}
        </p>
        <h3 className="text-2xl font-semibold text-slate-800 mt-1 font-mono tracking-tight">
          {value ?? 0}
        </h3>
        {description && (
          <p className="text-xs text-slate-500 mt-1 truncate">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}
