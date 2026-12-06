import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import type { ListQuery } from '../../api/collections';
import { renderWithProviders } from '../../test/render';
import { displayLot, displaySummary, displayUuid } from '../../test/display';
import {
  stationId,
  stationStyleId,
  stationOverview,
  stationPage,
} from '../../test/stationDisplay';
import { stationQueues, type StationQueueQuery } from './stationDisplayTypes';
import { StationTvView } from './StationTvView';
import { StationTvRoute } from './StationTvRoute';
import { DashboardPage } from './DashboardPage';
import { TvLaunchDialog } from './TvLaunchDialog';

beforeEach(() => {
  vi.spyOn(apiClient, 'get').mockImplementation(async (url, config) => {
    if (url === `displays/stations/${stationId}/overview`)
      return {
        status: 200,
        data: (config?.params as { styleId?: string } | undefined)?.styleId
          ? {
              ...stationOverview,
              scope: {
                styleId: stationStyleId,
                styleNumber: 'STY-001',
                productReference: 'STY-001',
                label: 'STY-001',
              },
            }
          : stationOverview,
      };
    if (url === `displays/stations/${stationId}/lots`) {
      const query = config!.params as StationQueueQuery;
      return {
        status: 200,
        data: stationPage(query.queue, query.page, query.size),
      };
    }
    if (url === 'displays/factory-summary')
      return { status: 200, data: displaySummary };
    if (url === 'dashboard') return { status: 200, data: displaySummary };
    throw new Error(`Unexpected GET ${url}`);
  });
  vi.spyOn(apiClient, 'post').mockImplementation(async (url, body) => {
    const query = body as ListQuery;
    if (url === 'dashboard/filter-options/styles')
      return {
        status: 200,
        data: {
          items: [{ id: stationStyleId, style_number: 'STY-001' }],
          page: query.page,
          size: query.size,
          totalElements: 1,
        },
      };
    return {
      status: 200,
      data: {
        items: [displayLot],
        page: query.page,
        size: query.size,
        totalElements: 1,
      },
    };
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('shows backend station quantities, distinct work queues and accurate timing in the TV theme', async () => {
  renderWithProviders(<StationTvView stationId={stationId} onExit={vi.fn()} />);
  await screen.findByRole('heading', { name: 'Washing' });
  expect(document.title).toBe('Washing - Station TV');
  expect(screen.getByRole('img', { name: 'NoWash' })).toBeVisible();
  expect(screen.getByText('All styles')).toBeVisible();
  expect(
    screen.getByText(
      '1 lot has no quantity; totals include known quantities only.',
    ),
  ).toBeVisible();
  expect(screen.getByRole('note')).toHaveTextContent('5 delayed lots');
  expect(screen.getByRole('note')).toHaveTextContent(
    'Largest delay: CURRENT-LOT-0',
  );
  expect(screen.getByText('06/12/2026, 10:00')).toBeVisible();
  const current = within(screen.getByRole('region', { name: 'Current work' }));
  expect(current.getAllByRole('article')).toHaveLength(2);
  expect(current.queryByRole('button')).not.toBeInTheDocument();
  const card = within(current.getByRole('article', { name: 'CURRENT-LOT-0' }));
  expect(card.getByText('125%')).toBeVisible();
  expect(card.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  const details = within(card.getByRole('group', { name: 'Lot details' }));
  for (const [label, value] of [
    ['Process', 'Washing'],
    ['Machines', 'Wash machine 1'],
    ['Active time', '2m 5s'],
    ['Planned time', '1m 40s'],
    ['Delay', '+25s'],
  ]) {
    const field = within(details.getByText(`${label}:`).parentElement!);
    expect(field.getByText(value)).toBeVisible();
  }
  expect(card.queryByText(/kg|PCS|ETA|Route/)).not.toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Incoming lots' })).toBeVisible();
  expect(
    screen.getByRole('region', { name: 'Ready to dispatch' }),
  ).toBeVisible();
  expect(apiClient.get).toHaveBeenCalledTimes(2);
});

it('quietly refreshes from the overview, then independently rotates all queues and wraps every page', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const { unmount } = renderWithProviders(
    <StationTvView
      stationId={stationId}
      styleId={stationStyleId}
      onExit={vi.fn()}
    />,
  );
  const first = await screen.findByRole('article', { name: 'CURRENT-LOT-0' });
  const panel = first.parentElement;
  await act(async () => {
    vi.advanceTimersByTime(5000);
  });
  expect(screen.getByRole('article', { name: 'CURRENT-LOT-0' })).toBe(first);
  expect(first.parentElement).toBe(panel);
  expect(panel).not.toHaveClass('tv-page-enter');
  expect(screen.getByText('Next page in: 10 sec')).toBeVisible();
  for (const [page, index] of [
    [1, 2],
    [2, 4],
    [0, 0],
  ]) {
    await act(async () => {
      vi.advanceTimersByTime(page === 1 ? 10000 : 15000);
    });
    for (const queue of stationQueues)
      await screen.findByRole('article', { name: `${queue}-LOT-${index}` });
    if (page > 0)
      for (const queue of stationQueues)
        expect(apiClient.get).toHaveBeenCalledWith(
          `displays/stations/${stationId}/lots`,
          expect.objectContaining({
            params: {
              queue,
              page,
              size: 2,
              search: '',
              styleId: stationStyleId,
            },
          }),
        );
  }
  expect(screen.getByText('Next page in: 15 sec')).toBeVisible();
  expect(
    vi
      .mocked(apiClient.get)
      .mock.calls.filter(([url]) => url === 'displays/factory-summary'),
  ).toHaveLength(1);
  unmount();
  const calls = vi.mocked(apiClient.get).mock.calls.length;
  await act(async () => {
    vi.advanceTimersByTime(30000);
  });
  expect(apiClient.get).toHaveBeenCalledTimes(calls);
});

it('retains the last station data on errors and recovers through polling', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  renderWithProviders(<StationTvView stationId={stationId} onExit={vi.fn()} />);
  await screen.findByText('CURRENT-LOT-0');
  const original = vi.mocked(apiClient.get).getMockImplementation()!;
  vi.mocked(apiClient.get).mockResolvedValue({
    status: 503,
    data: { detail: 'Station temporarily unavailable' },
  });
  await act(async () => {
    vi.advanceTimersByTime(5000);
  });
  expect(await screen.findByText('Updates interrupted')).toBeVisible();
  expect(screen.getByText('CURRENT-LOT-0')).toBeVisible();
  expect(screen.getByText('Station temporarily unavailable')).toBeVisible();
  vi.mocked(apiClient.get).mockImplementation(original);
  await act(async () => {
    vi.advanceTimersByTime(5000);
  });
  await screen.findByText('Live');
  expect(screen.queryByText('Updates interrupted')).not.toBeInTheDocument();
});

it('aborts pending station requests on close', async () => {
  const signals: AbortSignal[] = [];
  vi.mocked(apiClient.get).mockImplementation((_, config) => {
    signals.push(config!.signal as AbortSignal);
    return new Promise(() => {});
  });
  const { unmount } = renderWithProviders(
    <StationTvView stationId={stationId} onExit={vi.fn()} />,
  );
  await waitFor(() => expect(signals).toHaveLength(2));
  unmount();
  expect(signals.every((signal) => signal.aborted)).toBe(true);
});

it('opens the station launcher from Dashboard, selects a station/style and exits back', async () => {
  const user = userEvent.setup();
  renderWithProviders(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route
          path="/dashboard/station-tv/:stationId"
          element={<StationTvRoute />}
        />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText('Live updates');
  await user.click(screen.getByRole('button', { name: 'TV view' }));
  const dialog = within(screen.getByRole('dialog', { name: 'TV view' }));
  await user.click(dialog.getByRole('combobox', { name: 'View type' }));
  await user.click(await screen.findByRole('option', { name: 'Station view' }));
  expect(dialog.getByRole('button', { name: 'Launch' })).toBeDisabled();
  await user.click(dialog.getByRole('combobox', { name: /Station/ }));
  await user.click(await screen.findByRole('option', { name: 'Washing' }));
  await user.click(dialog.getByRole('combobox', { name: 'Style (optional)' }));
  await user.click(await screen.findByRole('option', { name: 'STY-001' }));
  expect(
    dialog.queryByRole('combobox', { name: /Process/ }),
  ).not.toBeInTheDocument();
  await user.click(dialog.getByRole('button', { name: 'Launch' }));
  await screen.findByRole('heading', { name: 'Washing' });
  expect(apiClient.post).toHaveBeenCalledWith(
    'dashboard/filter-options/styles',
    expect.objectContaining({ stationId, routeScope: 'ANY' }),
    expect.anything(),
  );
  expect(apiClient.get).toHaveBeenCalledWith(
    `displays/stations/${stationId}/overview`,
    expect.objectContaining({ params: { styleId: stationStyleId } }),
  );
  await user.click(screen.getByRole('button', { name: 'Exit TV view' }));
  await screen.findByRole('button', { name: 'TV view' });
});

it('opens a bookmarked station link directly and rejects malformed station IDs without a request', async () => {
  const { unmount } = renderWithProviders(
    <MemoryRouter initialEntries={[`/dashboard/station-tv/${stationId}`]}>
      <Routes>
        <Route
          path="/dashboard/station-tv/:stationId"
          element={<StationTvRoute />}
        />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'Washing' });
  unmount();
  vi.mocked(apiClient.get).mockClear();
  renderWithProviders(
    <MemoryRouter initialEntries={['/dashboard/station-tv/invalid']}>
      <Routes>
        <Route
          path="/dashboard/station-tv/:stationId"
          element={<StationTvRoute />}
        />
      </Routes>
    </MemoryRouter>,
  );
  expect(
    screen.getByText('The station display link is invalid.'),
  ).toBeVisible();
  expect(apiClient.get).not.toHaveBeenCalled();
});

it('keeps the station display open when fullscreen is unavailable', async () => {
  const user = userEvent.setup();
  const exit = vi.fn();
  renderWithProviders(<StationTvView stationId={stationId} onExit={exit} />);
  await screen.findByText('CURRENT-LOT-0');
  await user.click(screen.getByRole('button', { name: 'Fullscreen' }));
  await screen.findByText('Fullscreen is unavailable. TV view remains active.');
  expect(exit).not.toHaveBeenCalled();
});

it('shows actual storage, nullable timing and skipped station work without false completion', async () => {
  const current = stationOverview.queues.current;
  const outgoing = stationOverview.queues.readyToDispatch;
  const data = {
    ...stationOverview,
    queues: {
      ...stationOverview.queues,
      current: {
        ...current,
        items: current.items.map((item) => ({
          ...item,
          workStatus: 'STORED',
          activeMachines: [],
          location: {
            type: 'STORAGE',
            id: displayUuid(19),
            code: 'U-19',
            name: 'Storage Unit U-19',
          },
          timing: {
            plannedDurationSeconds: null,
            activeElapsedSeconds: null,
            delaySeconds: null,
            elapsedPlannedPercent: null,
            waitingSeconds: null,
          },
        })),
      },
      readyToDispatch: {
        ...outgoing,
        items: outgoing.items.map((item) => ({
          ...item,
          stationOutcome: 'SKIPPED',
        })),
      },
    },
  };
  vi.mocked(apiClient.get).mockImplementation(async (url) => ({
    status: 200,
    data: url === 'displays/factory-summary' ? displaySummary : data,
  }));
  renderWithProviders(<StationTvView stationId={stationId} onExit={vi.fn()} />);
  const card = within(
    await screen.findByRole('article', { name: 'CURRENT-LOT-0' }),
  );
  expect(card.getByText('Storage Unit U-19')).toBeVisible();
  expect(card.getByText('stored')).toBeVisible();
  expect(card.queryByText('Timing unavailable')).not.toBeInTheDocument();
  const details = within(card.getByRole('group', { name: 'Lot details' }));
  for (const label of ['Active time', 'Planned time']) {
    expect(details.queryByText(`${label}:`)).not.toBeInTheDocument();
  }
  expect(
    card.queryByRole('group', { name: 'Waiting time' }),
  ).not.toBeInTheDocument();
  expect(card.queryByRole('progressbar')).not.toBeInTheDocument();
  expect(card.queryByText(/Wash machine 1/)).not.toBeInTheDocument();
  const ready = within(
    screen.getByRole('article', { name: 'READY_TO_DISPATCH-LOT-0' }),
  );
  expect(
    within(ready.getByRole('group', { name: 'Lot details' })).getByText(
      'skipped',
    ),
  ).toBeVisible();
});

it('keeps waiting time highlighted at the right of the second row, outside the scrolling fields', async () => {
  const data = {
    ...stationOverview,
    queues: {
      ...stationOverview.queues,
      current: {
        ...stationOverview.queues.current,
        items: stationOverview.queues.current.items.map((item) => ({
          ...item,
          workStatus: 'PAUSED',
          process: { ...item.process!, status: 'PAUSED' },
          timing: { ...item.timing, waitingSeconds: 75 },
        })),
      },
    },
  };
  vi.mocked(apiClient.get).mockImplementation(async (url) => ({
    status: 200,
    data: url === 'displays/factory-summary' ? displaySummary : data,
  }));
  renderWithProviders(<StationTvView stationId={stationId} onExit={vi.fn()} />);
  const card = within(
    await screen.findByRole('article', { name: 'CURRENT-LOT-0' }),
  );
  const waiting = card.getByRole('group', { name: 'Waiting time' });
  expect(within(waiting).getByText('Waiting')).toBeVisible();
  expect(within(waiting).getByText('1m 15s')).toBeVisible();
  expect(waiting.closest('.tv-lot-bottom')).not.toBeNull();
  expect(waiting.closest('.station-card-details')).toBeNull();
  expect(waiting.closest('.station-details-ticker')).toBeNull();
  expect(waiting).toHaveClass('station-waiting-time');
  expect(
    within(card.getByRole('group', { name: 'Lot details' })).queryByText(
      'Waiting:',
    ),
  ).not.toBeInTheDocument();
  const incoming = within(
    screen.getByRole('article', { name: 'INCOMING-LOT-0' }),
  );
  expect(
    within(incoming.getByRole('group', { name: 'Waiting time' })).getByText(
      '5m',
    ),
  ).toBeVisible();
});

it('loads style choices in environment-sized pages and clears selection when station changes', async () => {
  vi.stubEnv('VITE_FILTER_OPTIONS_PAGE_SIZE', '10');
  const user = userEvent.setup();
  vi.mocked(apiClient.post).mockImplementation(async (_, body) => {
    const query = body as ListQuery;
    return {
      status: 200,
      data: {
        page: query.page,
        size: query.size,
        totalElements: 12,
        items: Array.from(
          { length: query.page === 0 ? 10 : 2 },
          (_, index) => ({
            id: displayUuid(100 + query.page * 10 + index),
            style_number: `STYLE-${query.page * 10 + index}`,
          }),
        ),
      },
    };
  });
  renderWithProviders(
    <MemoryRouter>
      <TvLaunchDialog
        stations={displaySummary.stations.items}
        onClose={vi.fn()}
        onLaunchFactory={vi.fn()}
      />
    </MemoryRouter>,
  );
  await user.click(screen.getByRole('combobox', { name: 'View type' }));
  await user.click(await screen.findByRole('option', { name: 'Station view' }));
  await user.click(screen.getByRole('combobox', { name: /Station/ }));
  await user.click(await screen.findByRole('option', { name: 'Washing' }));
  await user.click(screen.getByRole('combobox', { name: 'Style (optional)' }));
  await screen.findByRole('option', { name: 'STYLE-0' });
  await user.click(screen.getByRole('button', { name: 'Load more styles' }));
  await waitFor(() =>
    expect(apiClient.post).toHaveBeenCalledWith(
      'dashboard/filter-options/styles',
      expect.objectContaining({ page: 1, size: 10, stationId }),
      expect.anything(),
    ),
  );
  await user.click(screen.getByRole('combobox', { name: 'Style (optional)' }));
  await user.click(await screen.findByRole('option', { name: 'STYLE-11' }));
  await user.click(screen.getByRole('combobox', { name: /Station/ }));
  await user.click(await screen.findByRole('option', { name: 'Drying' }));
  expect(
    screen.getByRole('combobox', { name: 'Style (optional)' }),
  ).toHaveValue('');
  await user.click(screen.getByRole('combobox', { name: 'View type' }));
  await user.click(
    await screen.findByRole('option', { name: 'Factory overview' }),
  );
  expect(
    screen.queryByRole('combobox', { name: /Station/ }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole('combobox', { name: 'View type' }));
  await user.click(await screen.findByRole('option', { name: 'Station view' }));
  expect(screen.getByRole('combobox', { name: /Station/ })).toHaveValue('');
  expect(
    screen.queryByRole('combobox', { name: 'Style (optional)' }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Launch' })).toBeDisabled();
});

it('defaults the shared chooser to factory view and supports cancel without loading station data', async () => {
  const user = userEvent.setup();
  const close = vi.fn();
  const launchFactory = vi.fn();
  renderWithProviders(
    <MemoryRouter>
      <TvLaunchDialog
        stations={[]}
        onClose={close}
        onLaunchFactory={launchFactory}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole('combobox', { name: 'View type' })).toHaveTextContent(
    'Factory overview',
  );
  expect(screen.getByRole('button', { name: 'Launch' })).toBeEnabled();
  expect(
    screen.queryByRole('combobox', { name: /Station/ }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole('combobox', { name: 'View type' }));
  await user.click(await screen.findByRole('option', { name: 'Station view' }));
  expect(screen.getByRole('button', { name: 'Launch' })).toBeDisabled();
  await user.click(screen.getByRole('combobox', { name: 'View type' }));
  await user.click(
    await screen.findByRole('option', { name: 'Factory overview' }),
  );
  expect(screen.getByRole('button', { name: 'Launch' })).toBeEnabled();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(close).toHaveBeenCalledOnce();
  expect(launchFactory).not.toHaveBeenCalled();
  expect(apiClient.get).not.toHaveBeenCalled();
  expect(apiClient.post).not.toHaveBeenCalled();
});

it('formats the header in the factory timezone rather than the station timestamp offset', async () => {
  const original = vi.mocked(apiClient.get).getMockImplementation()!;
  vi.mocked(apiClient.get).mockImplementation(async (url, config) => {
    if (url === 'displays/factory-summary')
      return {
        status: 200,
        data: {
          ...displaySummary,
          productionTrend: {
            ...displaySummary.productionTrend,
            timezone: 'America/New_York',
          },
        },
      };
    return original(url, config);
  });
  renderWithProviders(<StationTvView stationId={stationId} onExit={vi.fn()} />);
  await screen.findByText('05/12/2026, 23:30');
  expect(screen.queryByText(/UTC\+05:30/)).not.toBeInTheDocument();
});
