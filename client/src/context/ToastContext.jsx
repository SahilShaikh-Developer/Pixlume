import { createContext, useCallback, useContext, useState } from 'react';
import { MaterialIcon } from '../components/ui/MaterialIcon.jsx';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, message, tone = 'success', duration = 4000 }) => {
      const id = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, tone }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
      return id;
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, removeToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const isError = toast.tone === 'error';
          return (
            <div
              key={toast.id}
              role={isError ? 'alert' : 'status'}
              className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 shadow-lg ${
                isError
                  ? 'border-error bg-error-container text-on-error-container'
                  : 'border-primary/40 bg-surface-container-high text-on-surface'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <MaterialIcon
                  name={isError ? 'error' : 'check_circle'}
                  filled
                  className={isError ? 'text-error' : 'text-primary'}
                />
                <div className="text-body-sm">
                  {toast.title && <p className="font-semibold">{toast.title}</p>}
                  {toast.message && <p className="text-on-surface-variant">{toast.message}</p>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                aria-label="Close notification"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-on-surface-variant hover:text-on-surface"
              >
                <MaterialIcon name="close" size="text-[18px]" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
