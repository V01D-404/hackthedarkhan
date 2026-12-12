'use client';

// One store, two drivers:
//   demo  — React state + versioned localStorage, fictional seed data, everything in ONE browser.
//   live  — state comes from GET /api/state (role-scoped, from PostgreSQL); actions POST to /api/actions.
//           If the server cannot be reached the store reports an error; it NEVER falls back to fictional data.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { LIVE } from '@/lib/app-mode';
import { l } from '@/lib/i18n/core';
import type { LiveExtra } from '@/server/view';
import type { Action } from './actions';
import { createSeed, emptyState, isValidState, STORAGE_KEY } from './seed';
import type { DemoState, Outcome } from './types';

type Transition = (s: DemoState) => Outcome;

export interface LiveUser {
  isOwner?: boolean;
  id: string;
  email: string;
  displayName: string;
  roles: string[];
  emailVerified: boolean;
  isFixture: boolean;
  mfa?: { enabled: boolean; passed: boolean; staffPending: boolean };
}

interface StoreValue {
  state: DemoState;
  hydrated: boolean;
  recoveredFromCorruption: boolean;
  /** Live mode only. */
  live: boolean;
  user: LiveUser | null;
  extra: LiveExtra | null;
  /** Live mode: the server could not be reached on the last attempt. */
  offline: boolean;
  /** Apply a pure local transition (browser-only concerns such as the tour). */
  run: (t: Transition) => Outcome;
  /** Run a named action: locally in demo mode, on the server in live mode. */
  dispatch: (a: Action) => Promise<Outcome>;
  refresh: () => Promise<void>;
  reset: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

function readStored(): { state: DemoState | null; corrupted: boolean } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { state: null, corrupted: false };
    const parsed: unknown = JSON.parse(raw);
    return isValidState(parsed) ? { state: parsed, corrupted: false } : { state: null, corrupted: true };
  } catch {
    return { state: null, corrupted: true };
  }
}

const OFFLINE = l('Сервертэй холбогдож чадсангүй. Өгөгдөл хадгалагдаагүй — дахин оролдоно уу.', 'Could not reach the server. Nothing was saved — please try again.');

export function DemoStoreProvider({ children }: { children: ReactNode }) {
  const pathname=usePathname();
  const standalone=pathname==='/staff'||pathname==='/event'||pathname?.startsWith('/results/');
  const [box, setBox] = useState(() => ({ state: LIVE ? emptyState() : createSeed(), hydrated: false, recovered: false }));
  const [session, setSession] = useState<{ user: LiveUser | null; extra: LiveExtra | null; offline: boolean }>({ user: null, extra: null, offline: false });
  const { state, hydrated, recovered } = box;
  const ref = useRef(state);
  const setState = useCallback((next: DemoState) => setBox((b) => ({ ...b, state: next })), []);

  /** Live: adopt the authoritative server state, keeping browser-only bits (tour). */
  const adopt = useCallback((body: { state: DemoState; extra: LiveExtra; user?: LiveUser | null }) => {
    const next = { ...body.state, tour: ref.current.tour };
    ref.current = next;
    setBox((b) => ({ ...b, state: next, hydrated: true }));
    setSession((s) => ({ user: body.user === undefined ? s.user : body.user, extra: body.extra, offline: false }));
  }, []);

  const refresh = useCallback(async () => {
    if (!LIVE) return;
    try {
      const res = await fetch('/api/state', { cache: 'no-store', credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      adopt(await res.json());
    } catch {
      setSession((s) => ({ ...s, offline: true }));
      setBox((b) => ({ ...b, hydrated: true }));
    }
  }, [adopt]);

  // ── demo driver: hydrate from localStorage after mount ──
  useEffect(() => {
    if (LIVE) return;
    const { state: stored, corrupted } = readStored();
    if (corrupted) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* storage unavailable — demo still works in memory */
      }
    }
    if (stored) ref.current = stored;
    // Reading browser storage is only possible after mount; applying it here is the intended
    // one-time sync with an external system and avoids a server/client hydration mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBox((b) => ({ state: stored ?? b.state, hydrated: true, recovered: b.recovered || corrupted }));
  }, []);

  useEffect(() => {
    if (LIVE || !hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* private mode / quota — keep working in memory */
    }
  }, [state, hydrated]);

  useEffect(() => {
    if (LIVE) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      const { state: stored } = readStored();
      const next = stored ?? createSeed();
      ref.current = next;
      setState(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [setState]);

  // ── live driver: load, then keep fresh (focus + a slow poll while the tab is visible) ──
  useEffect(() => {
    if (!LIVE || standalone) return;
    // Initial load from the server (external system); state is set when the response arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const onFocus = () => void refresh();
    const timer = window.setInterval(() => document.visibilityState === 'visible' && void refresh(), 20_000);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh,standalone]);

  const run = useCallback(
    (t: Transition) => {
      const outcome = t(ref.current);
      if (outcome.state !== ref.current) {
        ref.current = outcome.state;
        setState(outcome.state);
      }
      return outcome;
    },
    [setState],
  );

  const dispatch = useCallback(
    async (a: Action): Promise<Outcome> => {
      if (!LIVE || a.type === 'local') return run(a.local);
      try {
        const res = await fetch('/api/actions', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ type: a.type, payload: a.payload }),
        });
        const body = await res.json();
        if (body.state) adopt(body);
        else if (res.status === 401) void refresh();
        return { state: ref.current, ok: !!body.ok, message: body.message ?? '', meta: body.meta };
      } catch {
        setSession((s) => ({ ...s, offline: true }));
        return { state: ref.current, ok: false, message: OFFLINE };
      }
    },
    [adopt, refresh, run],
  );

  const reset = useCallback(() => {
    if (LIVE) return;
    const seed = createSeed();
    ref.current = seed;
    setBox((b) => ({ ...b, state: seed, recovered: false }));
  }, []);

  const value = useMemo(
    () => ({ state, hydrated, recoveredFromCorruption: recovered, live: LIVE, user: session.user, extra: session.extra, offline: session.offline, run, dispatch, refresh, reset }),
    [state, hydrated, recovered, session, run, dispatch, refresh, reset],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useDemo() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useDemo must be used inside <DemoStoreProvider>');
  return ctx;
}
