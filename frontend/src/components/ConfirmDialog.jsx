import React from 'react';
import Modal from './Modal';

/**
 * ConfirmDialog Component
 * A wrapper around Modal to ask for user confirmations (e.g. deactivate, audit lock, return).
 */
export default function ConfirmDialog({
  isOpen,
  title,
  message,
  onConfirm,
  onCancel,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  type = 'primary', // 'primary' | 'danger'
}) {
  const footer = (
    <>
      <button
        onClick={onCancel}
        className="px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium text-slate-700 transition"
      >
        {cancelText}
      </button>
      <button
        onClick={onConfirm}
        className={`px-4 py-2 text-white text-sm font-semibold rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 transition ${
          type === 'danger'
            ? 'bg-rose-600 hover:bg-rose-700 focus:ring-rose-500'
            : 'bg-primary-600 hover:bg-primary-700 focus:ring-primary-500'
        }`}
      >
        {confirmText}
      </button>
    </>
  );

  return (
    <Modal isOpen={isOpen} onClose={onCancel} title={title} footer={footer} size="sm">
      <p className="text-slate-600 text-sm">{message}</p>
    </Modal>
  );
}
