import React from 'react';
import { create } from 'zustand';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ToastAlert {
  id: string;
  message: string;
  type: 'success' | 'error' | 'warning' | 'info';
  duration?: number;
}

interface ToastStore {
  toasts: ToastAlert[];
  addToast: (message: string, type: ToastAlert['type'], duration?: number) => void;
  removeToast: (id: string) => void;
}

const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  addToast: (message, type, duration = 4000) => {
    const id = Math.random().toString(36).substring(2, 9);
    set((state) => ({
      toasts: [...state.toasts, { id, message, type, duration }]
    }));
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter(t => t.id !== id)
      }));
    }, duration);
  },
  removeToast: (id) => set((state) => ({
    toasts: state.toasts.filter(t => t.id !== id)
  }))
}));

export const toast = {
  success: (msg: string, duration?: number) => useToastStore.getState().addToast(msg, 'success', duration),
  error: (msg: string, duration?: number) => useToastStore.getState().addToast(msg, 'error', duration),
  warning: (msg: string, duration?: number) => useToastStore.getState().addToast(msg, 'warning', duration),
  info: (msg: string, duration?: number) => useToastStore.getState().addToast(msg, 'info', duration),
};

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToastStore();

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none">
      {toasts.map((t) => {
        let Icon = Info;
        let colorClasses = "";

        switch (t.type) {
          case 'success':
            Icon = CheckCircle2;
            colorClasses = "bg-emerald-500/10 text-emerald-500 border-emerald-500/20";
            break;
          case 'error':
            Icon = AlertCircle;
            colorClasses = "bg-red-500/10 text-red-500 border-red-500/20";
            break;
          case 'warning':
            Icon = AlertTriangle;
            colorClasses = "bg-amber-500/10 text-amber-500 border-amber-500/20";
            break;
          case 'info':
            Icon = Info;
            colorClasses = "bg-primary/10 text-primary border-primary/20";
            break;
        }

        return (
          <div
            key={t.id}
            className={cn(
              "flex items-start gap-3 p-4 rounded-lg border shadow-lg glass pointer-events-auto animate-in slide-in-from-right duration-200",
              colorClasses
            )}
            role="alert"
          >
            <Icon className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-foreground">{t.message}</div>
            <button
              onClick={() => removeToast(t.id)}
              className="text-foreground/40 hover:text-foreground hover:bg-foreground/5 p-1 rounded transition-colors shrink-0"
              aria-label="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
