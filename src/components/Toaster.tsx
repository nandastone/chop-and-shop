import { useSyncExternalStore } from "react";
import { Check, X } from "~/components/Icons";
import { toastStore } from "~/lib/toastStore";
import type { ToastItem } from "~/lib/toastStore";

const EMPTY_SNAPSHOT: ReadonlyArray<ToastItem> = [];

const VARIANT_CLASSES: Record<ToastItem["variant"], string> = {
  success: "bg-sage-50 border-sage-200 text-sage-800",
  error: "bg-red-50 border-red-200 text-red-700",
  info: "bg-white border-stone-200 text-stone-800",
};

export function Toaster() {
  const toasts = useSyncExternalStore(
    toastStore.subscribe,
    toastStore.getSnapshot,
    () => EMPTY_SNAPSHOT
  );

  if (toasts.length === 0) return null;

  return (
    <section
      aria-label="Notifications"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 px-4 w-full max-w-sm pointer-events-none no-print"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          role="status"
          onClick={() => toastStore.dismiss(item.id)}
          className={`pointer-events-auto flex items-center gap-2 px-4 py-3 rounded-xl border shadow-md text-sm font-medium cursor-pointer w-full ${VARIANT_CLASSES[item.variant]}`}
        >
          {item.variant === "success" && (
            <Check className="w-4 h-4 flex-shrink-0 text-sage-600" />
          )}
          <span className="flex-1">{item.message}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toastStore.dismiss(item.id);
            }}
            aria-label="Dismiss notification"
            className="p-0.5 rounded-lg opacity-60 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </section>
  );
}
