import { createContext, useContext } from 'react';

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastHook {
  show: (message: string, kind?: ToastKind) => void;
}

export const ToastContext = createContext<ToastHook | null>(null);

/**
 * Access the toast API. Must be used inside <ToastProvider>.
 */
export function useToast(): ToastHook {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
