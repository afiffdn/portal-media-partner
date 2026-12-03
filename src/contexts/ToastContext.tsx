import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { toastVariants } from '../lib/motion';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  variant: ToastVariant;
  message: string;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextId = 1;
const TOAST_DURATION_MS = 4500;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const prefersReduced = useReducedMotion();

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'info') => {
      const id = nextId++;
      setToasts((prev) => [...prev, { id, variant, message }]);
      setTimeout(() => dismiss(id), TOAST_DURATION_MS);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-md w-[calc(100vw-2.5rem)] pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout={!prefersReduced}
              variants={toastVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              role="status"
              className={`pointer-events-auto relative overflow-hidden flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg bg-white ${
                toast.variant === 'success'
                  ? 'border-emerald-200 text-[#0F1E33]'
                  : toast.variant === 'error'
                    ? 'border-red-200 text-[#0F1E33]'
                    : 'border-[#DCE4EF] text-[#0F1E33]'
              }`}
            >
              {toast.variant === 'success' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              {toast.variant === 'error' && (
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              {toast.variant === 'info' && (
                <Info className="w-4 h-4 text-[#1D63B8] shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <p className="flex-1 leading-snug">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Tutup notifikasi"
                className="text-[#5A6B82] hover:text-[#0F1E33] p-0.5 rounded focus-visible:outline-2 focus-visible:outline-[#1D63B8]"
              >
                <X className="w-4 h-4" />
              </button>

              {!prefersReduced && (
                <motion.div
                  aria-hidden="true"
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: TOAST_DURATION_MS / 1000, ease: 'linear' }}
                  style={{ transformOrigin: 'left center' }}
                  className={`absolute bottom-0 inset-x-0 h-0.5 ${
                    toast.variant === 'success'
                      ? 'bg-emerald-600/75'
                      : toast.variant === 'error'
                        ? 'bg-red-600/75'
                        : 'bg-[#F2B705]'
                  }`}
                />
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
