import { useEffect } from "react";
import { X } from "~/components/Icons";
import type { ReactNode } from "react";

export function Modal({
  onClose,
  title,
  children,
  scrollable = false,
}: {
  onClose: () => void;
  title: string;
  children: ReactNode;
  scrollable?: boolean;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white rounded-2xl p-6 max-w-sm w-full ${
          scrollable ? "max-h-[90vh] overflow-y-auto" : ""
        }`}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-stone-800">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-stone-100"
            aria-label="Close"
          >
            <X className="w-5 h-5 text-stone-400" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Delete",
}: {
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
}) {
  return (
    <Modal onClose={onClose} title={title}>
      <p className="text-stone-600 mb-6">{message}</p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 btn-secondary"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="flex-1 bg-red-500 text-white font-medium px-4 py-2.5 rounded-xl hover:bg-red-600 transition-colors"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
