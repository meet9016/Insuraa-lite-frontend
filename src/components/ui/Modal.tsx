/**
 * Modal dialog: title, optional description, close button, Escape to close and a backdrop.
 * `busy` keeps it open while something is being saved (no close by Escape, backdrop or the X).
 * Sizes: sm 384px, md 448px, lg 512px, xl 576px, 2xl 768px. A bottom sheet on phones.
 * Rendered in a portal on document.body, so the page's layout (e.g. space-y margins, sticky or
 * transformed parents) can never shift or clip it.
 */
'use client';

import React, { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  busy?: boolean;
  footer?: React.ReactNode;
}

const WIDTHS = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-lg', xl: 'sm:max-w-xl', '2xl': 'sm:max-w-3xl' };

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, description, children, size = 'md', busy = false, footer }) => {
  const titleId = useId();
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose, busy]);

  if (!isOpen || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/40 backdrop-blur-[2px]"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={cn('w-full rounded-t-card sm:rounded-card bg-white shadow-lift flex flex-col max-h-[92vh] ins-fade-in', WIDTHS[size])}>
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-slate-900/[0.06]">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[16px] font-semibold tracking-tight text-slate-900">{title}</h2>
            {description && <div className="text-[13px] text-slate-500 mt-0.5">{description}</div>}
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-40">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 sm:px-6 py-5 overflow-y-auto">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 px-5 sm:px-6 py-4 border-t border-slate-900/[0.06]">{footer}</div>}
      </div>
    </div>,
    document.body
  );
};
