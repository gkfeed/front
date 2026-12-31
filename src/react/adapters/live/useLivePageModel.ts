import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { TFunction } from 'i18next';

import { getRequestErrorMessage } from '../../presentation/requestErrorMessage';
import { getAllFeeds, getFeedItems } from '../../services/feeds';
import { readLiveCandidateCatalog, writeLiveCandidateCatalog } from '../../services/liveCandidateCatalog';
import { useAuth } from '../../state/useAuth';
import {
  catalogCandidates, deduplicateLiveEvents, mergeCandidates, needsFullScan,
  reconcileCatalog, scheduleProviderCandidates,
} from '../../features/live/liveCatalog';
import type { LiveCandidate, LiveCandidateCatalog, LiveEvent, LiveProviderRuntime } from '../../domain/liveEvents';

const REFRESH_INTERVAL_MS = 60_000;
const SNAPSHOT_MAX_AGE_MS = 5 * 60_000;
type ProviderState = 'loading' | 'healthy' | 'warning' | 'error';

export function useLivePageModel<Provider extends LiveProviderRuntime>(
  t: TFunction,
  providers: readonly Provider[],
) {
  const { user } = useAuth();
  const username = user?.name ?? '';
  const [candidates, setCandidates] = useState<LiveCandidate[]>([]);
  const candidatesRef = useRef<LiveCandidate[]>([]);
  const [events, setEvents] = useState<Record<string, LiveEvent>>({});
  const eventsRef = useRef<Record<string, LiveEvent>>({});
  const [providerStates, setProviderStates] = useState<Record<string, ProviderState>>({});
  const [scannedItems, setScannedItems] = useState(0);
  const [scanComplete, setScanComplete] = useState(false);
  const [scanFailure, setScanFailure] = useState<unknown>(null);
  const [lastSuccessfulAt, setLastSuccessfulAt] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const cycleRunning = useRef<AbortSignal | null>(null);
  const activeController = useRef<AbortController | null>(null);
  const previousUsername = useRef<string | null>(null);
  const scanCyclePending = useRef(false);
  const manualRefreshPending = useRef(false);
  const initialScanRunning = useRef(true);
  const catalogRef = useRef<LiveCandidateCatalog | undefined>(undefined);
  const lastDiscoveryAtRef = useRef(0);
  const activePlayback = useRef(new Set<string>());
  const lastChecked = useRef(new Map<string, number>());
  const cycleRef = useRef<(signal: AbortSignal) => Promise<void>>(async () => {});

  const setCandidateState = useCallback((next: LiveCandidate[]) => {
    candidatesRef.current = next;
    setCandidates(next);
  }, []);
  const commitCandidates = useCallback((next: LiveCandidate[]) => {
    setCandidateState(next);
    const keys = new Set(next.map((candidate) => candidate.key));
    setEvents((current) => {
      const retained = Object.fromEntries(Object.entries(current).filter(([key]) => keys.has(key)));
      eventsRef.current = retained;
      return retained;
    });
    for (const key of lastChecked.current.keys()) {
      if (!keys.has(key)) lastChecked.current.delete(key);
    }
  }, [setCandidateState]);

  const scanCatalog = useCallback(async (signal: AbortSignal, initial: boolean) => {
    if (!user || signal.aborted) return;
    const previous = catalogRef.current;
    const baseline = needsFullScan(previous, providers, Date.now()) ? undefined : previous;
    const boundary = baseline?.newestItemId;
    if (!baseline) setScanComplete(false);
    setScanFailure(null);
    setScannedItems(0);
    let offset = 0;
    try {
      const items = await getFeedItems(user, undefined, signal, (loaded) => {
        if (signal.aborted) return false;
        const page = loaded.slice(offset);
        if (initial) {
          setCandidateState(mergeCandidates(candidatesRef.current, catalogCandidates(page, providers, offset)));
          if (cycleRunning.current === signal) scanCyclePending.current = true;
          else void cycleRef.current(signal);
        }
        offset = loaded.length;
        setScannedItems(offset);
        return boundary == null || !page.some((item) => item.id === boundary);
      }, 100);
      if (signal.aborted) return;
      const feeds = await getAllFeeds(user, signal);
      if (signal.aborted) return;
      const activeIds = new Set(feeds.map(({ id }) => id));
      const next = reconcileCatalog(items, providers, activeIds, baseline, Date.now());
      await writeLiveCandidateCatalog(username, next, signal);
      if (signal.aborted) return;
      catalogRef.current = next;
      commitCandidates(next.candidates);
      lastDiscoveryAtRef.current = Date.now();
      setLastSuccessfulAt(lastDiscoveryAtRef.current);
      markEmptyProvidersHealthy(next.candidates, providers, setProviderStates);
      return true;
    } catch (error) {
      if (signal.aborted) return;
      setScanFailure(error);
      if (initial) markEmptyProvidersHealthy(candidatesRef.current, providers, setProviderStates);
    } finally {
      if (!signal.aborted) setScanComplete(true);
    }
  }, [commitCandidates, providers, setCandidateState, user, username]);

  const runCycle = useCallback(async (signal: AbortSignal) => {
    if (cycleRunning.current === signal || signal.aborted) return;
    cycleRunning.current = signal;
    setRefreshing(true);
    let successfulUpdates = 0;
    try {
      if (
        !initialScanRunning.current
        && user
        && username
        && Date.now() - lastDiscoveryAtRef.current >= REFRESH_INTERVAL_MS
      ) {
        await scanCatalog(signal, false);
      }
      if (signal.aborted) return;
      await Promise.all(providers.map(async (provider) => {
        const providerCandidates = candidatesRef.current.filter((candidate) => candidate.providerId === provider.id);
        if (providerCandidates.length === 0) {
          if (scanComplete) setProviderStates((current) => ({ ...current, [provider.id]: 'healthy' }));
          return;
        }
        const scheduled = scheduleProviderCandidates(provider, providerCandidates, eventsRef.current, lastChecked.current);
        // Failed attempts must also rotate out of the next dormant batch.
        const attemptedAt = Date.now();
        for (const candidate of scheduled) lastChecked.current.set(candidate.key, attemptedAt);
        try {
          const result = await provider.check(scheduled, signal);
          if (signal.aborted) return;
          const checkedAt = Date.now();
          successfulUpdates += result.updates.length;
          setEvents((current) => {
            if (signal.aborted) return current;
            const next = { ...current };
            for (const update of result.updates) {
              if (update.status === 'live' && update.data) {
                const candidate = candidatesRef.current.find((value) => value.key === update.key);
                if (candidate) next[update.key] = { candidate, data: update.data, checkedAt };
              } else if (provider.preserveEndedPlayback && activePlayback.current.has(update.key) && next[update.key]) {
                next[update.key] = { ...next[update.key], checkedAt, ended: true };
              } else {
                delete next[update.key];
              }
            }
            eventsRef.current = next;
            return next;
          });
          setProviderStates((current) => ({
            ...current,
            [provider.id]: result.failures === 0
              ? 'healthy'
              : result.updates.length === 0 ? 'error' : 'warning',
          }));
        } catch {
          if (!signal.aborted) setProviderStates((current) => ({ ...current, [provider.id]: 'error' }));
        }
      }));
      if (!signal.aborted && successfulUpdates > 0) setLastSuccessfulAt(Date.now());
    } finally {
      if (cycleRunning.current === signal) cycleRunning.current = null;
      if (!signal.aborted) setRefreshing(false);
      if (!signal.aborted) {
        const manualRefresh = manualRefreshPending.current;
        manualRefreshPending.current = false;
        if (manualRefresh) lastDiscoveryAtRef.current = 0;
        if (scanCyclePending.current || manualRefresh) {
          scanCyclePending.current = false;
          queueMicrotask(() => void cycleRef.current(signal));
        }
      }
    }
  }, [providers, scanCatalog, scanComplete, user, username]);
  cycleRef.current = runCycle;

  useEffect(() => {
    if (!user || !username) return;
    const controller = new AbortController();
    activeController.current = controller;
    const { signal } = controller;
    manualRefreshPending.current = false;
    const enabledProviderIds = new Set(providers.map((provider) => provider.id));
    const sameAccount = previousUsername.current === username;
    previousUsername.current = username;
    const retainedEvents = sameAccount ? Object.fromEntries(Object.entries(eventsRef.current)
      .filter(([, event]) => enabledProviderIds.has(event.candidate.providerId))) : {};
    candidatesRef.current = sameAccount
      ? candidatesRef.current.filter((candidate) => enabledProviderIds.has(candidate.providerId)) : [];
    eventsRef.current = retainedEvents;
    setCandidates(candidatesRef.current);
    setEvents(retainedEvents);
    setProviderStates((current) => Object.fromEntries(providers.map((provider) => [
      provider.id, sameAccount ? current[provider.id] ?? 'loading' : 'loading',
    ])));
    setScannedItems(0);
    setScanComplete(false);
    setScanFailure(null);
    setLastSuccessfulAt(null);
    if (!sameAccount) {
      activePlayback.current.clear();
      lastChecked.current.clear();
    } else {
      for (const key of activePlayback.current) if (!retainedEvents[key]) activePlayback.current.delete(key);
      const retainedKeys = new Set(candidatesRef.current.map((candidate) => candidate.key));
      for (const key of lastChecked.current.keys()) if (!retainedKeys.has(key)) lastChecked.current.delete(key);
    }
    initialScanRunning.current = true;
    catalogRef.current = undefined;
    lastDiscoveryAtRef.current = 0;
    scanCyclePending.current = false;
    setRefreshing(false);

    const keepEnabledCandidates = (values: readonly LiveCandidate[]) => (
      values.filter((candidate) => enabledProviderIds.has(candidate.providerId))
    );

    if (providers.length === 0) {
      initialScanRunning.current = false;
      setScanComplete(true);
      void writeLiveCandidateCatalog(username, {
        candidates: [],
        lastReconciledAt: Date.now(),
        newestItemId: null,
        providerIds: [],
      }, signal);
      return () => {
        controller.abort();
        if (activeController.current === controller) activeController.current = null;
      };
    }

    void (async () => {
      const cached = await readLiveCandidateCatalog(username);
      if (signal.aborted) return;
      if (cached) {
        const candidates = keepEnabledCandidates(cached.candidates);
        catalogRef.current = { ...cached, candidates };
        if (candidates.length) {
          setCandidateState(candidates);
          void cycleRef.current(signal);
        }
      }
      const completed = await scanCatalog(signal, true);
      if (signal.aborted) return;
      initialScanRunning.current = false;
      if (completed) {
        if (cycleRunning.current === signal) scanCyclePending.current = true;
        else void cycleRef.current(signal);
      }
    })();

    const refreshIntervalMs = providers.length > 0
      ? Math.min(...providers.map((provider) => provider.refreshIntervalMs))
      : REFRESH_INTERVAL_MS;
    const interval = window.setInterval(() => {
      setClock(Date.now());
      void cycleRef.current(signal);
    }, refreshIntervalMs);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setClock(Date.now());
        void cycleRef.current(signal);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      controller.abort();
      if (activeController.current === controller) activeController.current = null;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [user, providers, scanCatalog, setCandidateState, username]);

  const onPlaybackChange = useCallback((key: string, isOpen: boolean) => {
    if (isOpen) {
      activePlayback.current.add(key);
      return;
    }
    activePlayback.current.delete(key);
    setEvents((current) => {
      if (!current[key]?.ended) return current;
      const next = { ...current };
      delete next[key];
      eventsRef.current = next;
      return next;
    });
  }, []);

  // Expire snapshots at their deadline even between refresh ticks or during a slow request.
  useEffect(() => {
    const deadlines = Object.values(events)
      .filter((event) => !event.ended)
      .map((event) => event.checkedAt + SNAPSHOT_MAX_AGE_MS)
      .filter((deadline) => deadline > clock);
    if (deadlines.length === 0) return;
    const timer = window.setTimeout(() => setClock(Date.now()), Math.max(0, Math.min(...deadlines) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [clock, events]);

  const sections = useMemo(() => {
    const categories = new Map<string, {
      category: LiveProviderRuntime['category'];
      events: LiveEvent[];
      providerIds: string[];
    }>();
    for (const provider of providers) {
      const section = categories.get(provider.category.id) ?? { category: provider.category, events: [], providerIds: [] };
      section.providerIds.push(provider.id);
      section.events.push(...Object.values(events).filter((event) => (
        event.candidate.providerId === provider.id
        && (event.ended || clock - event.checkedAt < SNAPSHOT_MAX_AGE_MS)
      )));
      categories.set(provider.category.id, section);
    }
    return [...categories.values()]
      .map((section) => ({
        ...section,
        events: deduplicateLiveEvents(
          section.events.sort((a, b) => a.candidate.feedOrder - b.candidate.feedOrder),
        ),
        state: section.events.length > 0 && getSectionState(section.providerIds, providerStates) === 'error'
          ? 'warning' as const : getSectionState(section.providerIds, providerStates),
      }))
      .sort((a, b) => a.category.order - b.category.order);
  }, [clock, events, providerStates, providers]);

  return {
    candidates,
    sections,
    adapters: providers,
    scannedItems,
    scanComplete,
    scanError: scanFailure ? getRequestErrorMessage(scanFailure, t, 'live.indexError') : '',
    scanErrorHint: scanFailure ? getRequestErrorMessage(scanFailure, t, 'app.loadErrorHint') : '',
    lastSuccessfulAt,
    refreshing,
    refresh: () => {
      const signal = activeController.current?.signal;
      if (!signal || signal.aborted || providers.length === 0) return;
      if (cycleRunning.current === signal) {
        manualRefreshPending.current = true;
        return;
      }
      lastDiscoveryAtRef.current = 0;
      void cycleRef.current(signal);
    },
    onPlaybackChange,
    hasFreshEvents: sections.some((section) => section.events.some((event) => !event.ended)),
  };
}

function markEmptyProvidersHealthy(
  candidates: readonly LiveCandidate[],
  providers: readonly LiveProviderRuntime[],
  setState: Dispatch<SetStateAction<Record<string, ProviderState>>>,
): void {
  const providerIds = new Set(candidates.map((candidate) => candidate.providerId));
  setState((current) => Object.fromEntries(providers.map((provider) => [
    provider.id,
    providerIds.has(provider.id) ? current[provider.id] ?? 'loading' : 'healthy',
  ])));
}

function getSectionState(providerIds: readonly string[], states: Record<string, ProviderState>): ProviderState {
  const values = providerIds.map((id) => states[id] ?? 'loading');
  if (values.every((value) => value === 'loading')) return 'loading';
  if (values.every((value) => value === 'error')) return 'error';
  if (values.some((value) => value === 'error' || value === 'warning')) return 'warning';
  return 'healthy';
}
