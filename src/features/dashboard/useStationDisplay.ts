import { useEffect, useRef, useState } from 'react';
import type { ApiPage } from '../../api/collections';
import { dashboardFailure, getFactoryDisplay } from './dashboardApi';
import {
  getStationOverview,
  getStationQueue,
  overviewQueue,
} from './stationDisplayApi';
import {
  stationQueues,
  type StationQueue,
  type StationDisplayLot,
  type StationDisplayOverview,
} from './stationDisplayTypes';
import type { DashboardFailure } from './types';

// Rich station cards include process, timing and route details.
export const stationLotsPerPage = 2;
interface Screen {
  overview: StationDisplayOverview | null;
  timezone: string | null;
  queues: Partial<Record<StationQueue, ApiPage<StationDisplayLot>>>;
  failures: Partial<
    Record<StationQueue | 'overview' | 'timezone', DashboardFailure>
  >;
}
export function useStationDisplay(stationId: string, styleId?: string) {
  const [screen, setScreen] = useState<Screen>({
    overview: null,
    timezone: null,
    queues: {},
    failures: {},
  });
  const [pages, setPages] = useState<Record<StationQueue, number>>({
    INCOMING: 0,
    CURRENT: 0,
    READY_TO_DISPATCH: 0,
  });
  const [attempt, setAttempt] = useState(0);
  const factoryTimezone = useRef<string | null>(null);
  const refresh = screen.overview?.refreshIntervalSeconds ?? 5;
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function poll() {
      if (pending || controller.signal.aborted) return;
      pending = true;
      const paged = stationQueues.filter((queue) => pages[queue] > 0);
      const [overview, timezone, ...queues] = await Promise.allSettled([
        getStationOverview(stationId, styleId, controller.signal),
        factoryTimezone.current
          ? Promise.resolve(factoryTimezone.current)
          : getFactoryDisplay(controller.signal).then(
              (summary) => summary.productionTrend.timezone,
            ),
        ...paged.map((queue) =>
          getStationQueue(
            stationId,
            {
              queue,
              page: pages[queue],
              size: stationLotsPerPage,
              search: '',
              ...(styleId ? { styleId } : {}),
            },
            controller.signal,
          ),
        ),
      ] as const);
      if (!controller.signal.aborted && timezone.status === 'fulfilled')
        factoryTimezone.current = timezone.value;
      if (!controller.signal.aborted)
        setScreen((previous) => {
          const next: Screen = {
            overview: previous.overview,
            timezone:
              timezone.status === 'fulfilled'
                ? timezone.value
                : previous.timezone,
            queues: { ...previous.queues },
            failures: {},
          };
          if (timezone.status === 'rejected')
            next.failures.timezone = dashboardFailure(timezone.reason);
          if (overview.status === 'fulfilled') {
            next.overview = overview.value;
            for (const queue of stationQueues)
              if (pages[queue] === 0) {
                const first = overviewQueue(overview.value, queue);
                next.queues[queue] = {
                  ...first,
                  size: stationLotsPerPage,
                  items: first.items.slice(0, stationLotsPerPage),
                };
              }
          } else {
            next.failures.overview = dashboardFailure(overview.reason);
            for (const queue of stationQueues)
              if (pages[queue] === 0)
                next.failures[queue] = next.failures.overview;
          }
          queues.forEach((result, index) => {
            const queue = paged[index];
            if (result.status === 'fulfilled')
              next.queues[queue] = result.value;
            else next.failures[queue] = dashboardFailure(result.reason);
          });
          return next;
        });
      pending = false;
    }
    void poll();
    const timer = setInterval(() => void poll(), refresh * 1000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [stationId, styleId, pages, attempt, refresh]);
  function advance() {
    setPages((current) => {
      const next = { ...current };
      for (const queue of stationQueues) {
        const data = screen.queues[queue];
        if (!data || screen.failures[queue] || data.page !== current[queue])
          continue;
        const count = Math.max(
          1,
          Math.ceil(data.totalElements / stationLotsPerPage),
        );
        next[queue] = (current[queue] + 1) % count;
      }
      return stationQueues.some((queue) => next[queue] !== current[queue])
        ? next
        : current;
    });
  }
  return { ...screen, advance, retry: () => setAttempt((value) => value + 1) };
}
