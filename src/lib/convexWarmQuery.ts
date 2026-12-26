import { useConvex, useQuery } from "convex/react";
import { getFunctionName } from "convex/server";
import { useEffect } from "react";
import type {
  FunctionArgs,
  FunctionReference,
  FunctionReturnType,
} from "convex/server";

const DEFAULT_KEEP_ALIVE_MS = 10_000;

interface RetainedEntry {
  refCount: number;
  unsubscribe: () => void;
  timer: ReturnType<typeof setTimeout> | null;
}

/**
 * Keeps Convex query subscriptions alive briefly after unmount so switching
 * back and forth between tabs renders synchronously with zero loading flash.
 */
export class SubscriptionRetainer {
  private entries = new Map<string, RetainedEntry>();
  private ttlMs: number;

  constructor(ttlMs = DEFAULT_KEEP_ALIVE_MS) {
    this.ttlMs = ttlMs;
  }

  acquire(key: string, subscribe: () => () => void): () => void {
    let entry = this.entries.get(key);
    if (entry) {
      if (entry.timer !== null) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      entry.refCount += 1;
    } else {
      entry = {
        refCount: 1,
        unsubscribe: subscribe(),
        timer: null,
      };
      this.entries.set(key, entry);
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const current = this.entries.get(key);
      if (!current) return;
      current.refCount -= 1;
      if (current.refCount <= 0) {
        current.timer = setTimeout(() => {
          const latest = this.entries.get(key);
          if (latest && latest.refCount <= 0) {
            latest.unsubscribe();
            this.entries.delete(key);
          }
        }, this.ttlMs);
      }
    };
  }

  get activeCount(): number {
    return this.entries.size;
  }

  disposeAll(): void {
    for (const entry of this.entries.values()) {
      if (entry.timer !== null) {
        clearTimeout(entry.timer);
      }
      entry.unsubscribe();
    }
    this.entries.clear();
  }
}

const retainers = new WeakMap<object, SubscriptionRetainer>();

function getRetainer(client: object): SubscriptionRetainer {
  let retainer = retainers.get(client);
  if (!retainer) {
    retainer = new SubscriptionRetainer();
    retainers.set(client, retainer);
  }
  return retainer;
}

export function serializeQueryKey(
  queryName: string,
  args: Record<string, unknown>
): string {
  const keys = Object.keys(args).sort();
  const normalized: Record<string, unknown> = {};
  for (const key of keys) {
    normalized[key] = args[key];
  }
  return `${queryName}|${JSON.stringify(normalized)}`;
}

/**
 * Direct Convex reactive query with brief post-unmount subscription keep-alive.
 * Unlike sequential `useSuspenseQuery` calls, multiple `useWarmQuery` hooks in
 * one component subscribe in parallel in a single round-trip.
 */
export function useWarmQuery<TQuery extends FunctionReference<"query">>(
  query: TQuery,
  args: FunctionArgs<TQuery>
): FunctionReturnType<TQuery> | undefined {
  const convex = useConvex();
  const result = useQuery(query, args);
  const queryName = getFunctionName(query);
  const key = serializeQueryKey(queryName, args);

  useEffect(() => {
    const retainer = getRetainer(convex);
    return retainer.acquire(key, () => {
      const watch = convex.watchQuery(query, args);
      return watch.onUpdate(() => {});
    });
  }, [convex, key]);

  return result;
}
