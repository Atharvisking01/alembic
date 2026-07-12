import React from 'react';

/**
 * EmptyState Component
 * Displays a placeholder for empty screens or listings.
 * 
 * @param {React.ComponentType} icon - Lucide Icon component
 * @param {string} title - Heading
 * @param {string} description - Explanation
 * @param {string} [actionText] - Optional button text
 * @param {function} [onAction] - Optional button click callback
 */
export default function EmptyState({
  icon: Icon,
  title,
  description,
  actionText,
  onAction,
}) {
  return (
    <section className="flex flex-col items-center justify-center text-center p-8 bg-white border border-slate-200 border-dashed rounded-xl shadow-sm max-w-md mx-auto my-6">
      {Icon && (
        <div className="p-3 bg-slate-50 border border-slate-100 text-slate-400 rounded-full mb-4">
          <Icon className="w-8 h-8" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      <p className="text-xs text-slate-400 max-w-xs mt-1.5 leading-relaxed">
        {description}
      </p>
      {actionText && onAction && (
        <button
          onClick={onAction}
          className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 transition"
        >
          {actionText}
        </button>
      )}
    </section>
  );
}
