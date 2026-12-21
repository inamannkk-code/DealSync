"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { Check, AlertCircle, X, Info } from "lucide-react";

type ToastKind = "success" | "error" | "info";

interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

interface ToastContextValue {
  toast: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextValue>({ toast: () => {} });

let nextId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, kind: ToastKind = "success") => {
    const id = nextId++;
    setItems((prev) => [...prev, { id, message, kind }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const dismiss = (id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        className="fixed top-5 left-1/2 -translate-x-1/2 z-[100] flex flex-col items-center gap-2 max-w-md w-[calc(100%-2rem)] pointer-events-none"
        aria-live="polite"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className="pointer-events-auto flex items-center gap-2.5 rounded-lg bg-[#141414] text-white px-4 py-3 text-sm font-medium border border-white/10 shadow-lg"
          >
            {item.kind === "success" && (
              <Check className="w-4 h-4 text-[#34d389] shrink-0" strokeWidth={2} />
            )}
            {item.kind === "error" && (
              <AlertCircle className="w-4 h-4 text-[#ff6b57] shrink-0" strokeWidth={2} />
            )}
            {item.kind === "info" && (
              <Info className="w-4 h-4 text-white/70 shrink-0" strokeWidth={1.75} />
            )}
            <span className="flex-1 leading-snug">{item.message}</span>
            <button
              onClick={() => dismiss(item.id)}
              className="text-white/50 hover:text-white transition-colors"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
