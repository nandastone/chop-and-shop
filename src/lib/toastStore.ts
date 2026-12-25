export type ToastVariant = "success" | "error" | "info";

export interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

const DEFAULT_DURATION_MS = 3500;

export class ToastStore {
  private toasts: Array<ToastItem> = [];
  private listeners = new Set<() => void>();
  private timers = new Map<number, ReturnType<typeof setTimeout>>();
  private nextId = 1;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): ReadonlyArray<ToastItem> => {
    return this.toasts;
  };

  private emit() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  show(
    message: string,
    variant: ToastVariant = "info",
    durationMs = DEFAULT_DURATION_MS
  ): number {
    const id = this.nextId++;
    this.toasts = [...this.toasts, { id, message, variant }];
    this.emit();

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        this.dismiss(id);
      }, durationMs);
      this.timers.set(id, timer);
    }

    return id;
  }

  dismiss(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    const next = this.toasts.filter((t) => t.id !== id);
    if (next.length !== this.toasts.length) {
      this.toasts = next;
      this.emit();
    }
  }

  clear(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    if (this.toasts.length > 0) {
      this.toasts = [];
      this.emit();
    }
  }
}

export const toastStore = new ToastStore();

export const toast = {
  success: (message: string, durationMs?: number) =>
    toastStore.show(message, "success", durationMs),
  error: (message: string, durationMs?: number) =>
    toastStore.show(message, "error", durationMs),
  info: (message: string, durationMs?: number) =>
    toastStore.show(message, "info", durationMs),
  dismiss: (id: number) => toastStore.dismiss(id),
};
