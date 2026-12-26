"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

/** A named read of the API. The key identifies the data, so pages that share it also share the request. */
export interface Resource<T> {
  key: string;
  load: () => Promise<T>;
}

export interface ResourceState<T> {
  data: T | undefined;
  error: string | undefined;
  fetchedAt: number | undefined;
  loading: boolean;
}

/** Data younger than this is shown without asking again. */
const FRESH_MS = 60_000;
const REFRESH_MS = 5 * 60_000;
/** Session copies older than this are not shown: "today" could be yesterday. */
const KEEP_MS = 30 * 60_000;
const STORAGE_PREFIX = "archetype_nba_betting:";

const EMPTY: ResourceState<never> = { data: undefined, error: undefined, fetchedAt: undefined, loading: true };
const states = new Map<string, ResourceState<unknown>>();
const running = new Map<string, Promise<void>>();
const listeners = new Map<string, Set<() => void>>();

function publish(key: string, state: ResourceState<unknown>) {
  states.set(key, state);
  listeners.get(key)?.forEach((listener) => listener());
}

/** First read of a key: use the copy this browser tab kept, so a reload does not start from nothing. */
function read(key: string): ResourceState<unknown> {
  const known = states.get(key);
  if (known) return known;
  let initial: ResourceState<unknown> = EMPTY;
  try {
    const kept = JSON.parse(sessionStorage.getItem(STORAGE_PREFIX + key) ?? "null");
    if (kept && Date.now() - kept.fetchedAt < KEEP_MS) initial = { ...EMPTY, data: kept.data, fetchedAt: kept.fetchedAt };
  } catch {
    // Storage can be blocked or hold something unreadable: start empty.
  }
  states.set(key, initial);
  return initial;
}

function keep(key: string, data: unknown, fetchedAt: number) {
  try {
    sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify({ data, fetchedAt }));
  } catch {
    // Full or blocked storage only costs the instant reload.
  }
}

/** Puts data obtained by an explicit action where every page reads it. */
export function storeResource<T>(resource: Resource<T>, data: T) {
  const fetchedAt = Date.now();
  publish(resource.key, { data, error: undefined, fetchedAt, loading: false });
  keep(resource.key, data, fetchedAt);
}

export function fetchResource<T>(resource: Resource<T>): Promise<void> {
  const { key } = resource;
  const current = running.get(key);
  if (current) return current;
  publish(key, { ...read(key), loading: true });
  const request = resource
    .load()
    .then((data) => storeResource(resource, data))
    .catch((error: unknown) => {
      // The last good data stays on screen; the page says it could not be updated.
      publish(key, { ...read(key), error: error instanceof Error ? error.message : String(error), loading: false });
    })
    .finally(() => running.delete(key));
  running.set(key, request);
  return request;
}

/** Reads a resource, refreshes it every five minutes while the tab is visible, and keeps it between pages. */
export function useResource<T>(resource: Resource<T>): ResourceState<T> & { retry: () => void } {
  const { key } = resource;
  const subscribe = useCallback(
    (listener: () => void) => {
      const set = listeners.get(key) ?? new Set();
      set.add(listener);
      listeners.set(key, set);
      return () => {
        set.delete(listener);
      };
    },
    [key],
  );
  const state = useSyncExternalStore(subscribe, () => read(key), () => EMPTY) as ResourceState<T>;

  useEffect(() => {
    const refreshWhenOlderThan = (age: number) => {
      if (document.visibilityState !== "visible") return;
      const { fetchedAt } = read(resource.key);
      if (!fetchedAt || Date.now() - fetchedAt > age) void fetchResource(resource);
    };
    refreshWhenOlderThan(FRESH_MS);
    const onVisible = () => refreshWhenOlderThan(REFRESH_MS);
    const timer = window.setInterval(onVisible, 60_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [resource]);

  const retry = useCallback(() => void fetchResource(resource), [resource]);
  return { ...state, retry };
}

const clockListeners = new Set<() => void>();
let clockTimer: number | undefined;
let clockValue = 0;

function subscribeClock(listener: () => void) {
  clockListeners.add(listener);
  clockTimer ??= window.setInterval(() => {
    clockValue = Date.now();
    clockListeners.forEach((notify) => notify());
  }, 30_000);
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0) {
      window.clearInterval(clockTimer);
      clockTimer = undefined;
      clockValue = 0;
    }
  };
}

/** Current time, updated twice a minute. 0 while rendering on the server. */
export function useNow(): number {
  return useSyncExternalStore(subscribeClock, () => (clockValue ||= Date.now()), () => 0);
}
