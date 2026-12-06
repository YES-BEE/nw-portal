import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import type { ApiPage } from '../../api/collections';
import type { ProductionLotsQuery } from '../../api/productionFilters';
import { renderWithProviders } from '../../test/render';
import {
  displayLot as dashboardLot,
  displaySummary as dashboardResponse,
  displayUuid,
} from '../../test/display';
import { DashboardPage } from './DashboardPage';
import { FactoryTvView } from './FactoryTvView';
import { getDisplayLots } from './dashboardApi';

beforeEach(() => {
  vi.spyOn(apiClient, 'get').mockImplementation(async (url, config) => {
    if (url === 'dashboard' || url === 'displays/factory-summary')
      return { status: 200, data: dashboardResponse };
    const query = config?.params as ProductionLotsQuery;
    return {
      status: 200,
      data: {
        items: [
          {
            ...dashboardLot,
            id: displayUuid(query.page + 10),
            lot_number: `${query.status}-LOT-${query.page}`,
            status: query.status || dashboardLot.status,
          },
        ],
        page: query.page,
        size: query.size,
        totalElements: 7,
      },
    };
  });
  vi.spyOn(apiClient, 'post').mockImplementation((url, body, config) =>
    vi.mocked(apiClient.get).getMockImplementation()!(url, {
      ...config,
      params: body,
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('switches the dashboard to display APIs and exits back to the dashboard', async () => {
  const user = userEvent.setup();
  renderWithProviders(<DashboardPage />);
  await user.click(screen.getByRole('button', { name: 'TV view' }));
  const launcher = within(screen.getByRole('dialog', { name: 'TV view' }));
  expect(
    launcher.getByRole('combobox', { name: 'View type' }),
  ).toHaveTextContent('Factory overview');
  expect(
    launcher.queryByRole('combobox', { name: /Station/ }),
  ).not.toBeInTheDocument();
  await user.click(launcher.getByRole('button', { name: 'Launch' }));
  await screen.findByRole('heading', { name: 'Factory production' });
  expect(screen.getByRole('img', { name: 'NoWash' })).toBeVisible();
  expect(
    screen.queryByRole('region', { name: 'Station workload' }),
  ).not.toBeInTheDocument();
  await screen.findByText('IN_PROCESS-LOT-0');
  expect(apiClient.get).toHaveBeenCalledWith(
    'displays/factory-summary',
    expect.anything(),
  );
  expect(apiClient.get).toHaveBeenCalledWith(
    'displays/lots',
    expect.objectContaining({
      params: { page: 0, size: 3, search: '', status: 'IN_PROCESS' },
    }),
  );
  await user.click(screen.getByRole('button', { name: 'Exit TV view' }));
  expect(screen.getByRole('button', { name: 'TV view' })).toBeVisible();
  expect(
    screen.queryByRole('heading', { name: 'Factory production' }),
  ).not.toBeInTheDocument();
});

it('refreshes at the backend interval, rotates lot pages, and retains stale data on errors', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const { unmount } = renderWithProviders(<FactoryTvView onExit={vi.fn()} />);
  await screen.findByText('IN_PROCESS-LOT-0');
  await act(async () => {
    vi.advanceTimersByTime(15000);
  });
  await screen.findByText('IN_PROCESS-LOT-1');
  expect(apiClient.get).toHaveBeenCalledWith(
    'displays/lots',
    expect.objectContaining({
      params: { page: 1, size: 3, search: '', status: 'IN_PROCESS' },
    }),
  );
  vi.mocked(apiClient.get).mockResolvedValue({
    status: 503,
    data: { detail: 'Display temporarily unavailable' },
  });
  await act(async () => {
    vi.advanceTimersByTime(5000);
  });
  await screen.findByText('Updates interrupted');
  expect(screen.getByText('IN_PROCESS-LOT-1')).toBeVisible();
  unmount();
  const calls = vi.mocked(apiClient.get).mock.calls.length;
  await act(async () => {
    vi.advanceTimersByTime(30000);
  });
  expect(apiClient.get).toHaveBeenCalledTimes(calls);
});

it('aborts display requests when TV view closes', async () => {
  const signals: AbortSignal[] = [];
  vi.mocked(apiClient.get).mockImplementation((_, config) => {
    signals.push(config?.signal as AbortSignal);
    return new Promise(() => {});
  });
  const { unmount } = renderWithProviders(<FactoryTvView onExit={vi.fn()} />);
  await waitFor(() => expect(signals).toHaveLength(4));
  unmount();
  expect(signals.every((signal) => signal.aborted)).toBe(true);
});

it('rejects malformed display lot responses', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({
    status: 200,
    data: {
      items: [{ ...dashboardLot, progress_percent: 101 }],
      page: 0,
      size: 6,
      totalElements: 1,
    },
  });
  await expect(
    getDisplayLots({ page: 0, size: 6, search: '' }),
  ).rejects.toMatchObject({ failure: { kind: 'invalidResponse' } });
});

it('shows passive status counts and rotates every lane without any filter or paging clicks', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  renderWithProviders(<FactoryTvView onExit={vi.fn()} />);
  const incoming = within(
    screen.getByRole('region', { name: 'Incoming lots' }),
  );
  const current = within(
    screen.getByRole('region', { name: 'Current progress' }),
  );
  const outgoing = within(
    screen.getByRole('region', { name: 'Ready & completed' }),
  );
  await incoming.findByText('DISPATCHED-LOT-0');
  await current.findByText('IN_PROCESS-LOT-0');
  await outgoing.findByText('COMPLETED-LOT-0');
  for (const lane of [incoming, current, outgoing]) {
    expect(lane.queryByRole('button')).not.toBeInTheDocument();
    expect(lane.queryByRole('tab')).not.toBeInTheDocument();
    expect(lane.queryByRole('combobox')).not.toBeInTheDocument();
    for (const card of lane.getAllByRole('article')) {
      expect(
        within(card).getByTestId('ShoppingCartOutlinedIcon'),
      ).toBeVisible();
    }
  }
  expect(incoming.getByText('4', { exact: true })).toBeVisible();
  expect(current.getByText('2', { exact: true })).toBeVisible();
  expect(outgoing.getByText('3', { exact: true })).toBeVisible();
  for (const step of [
    {
      incoming: 'DISPATCHED-LOT-1',
      current: 'IN_PROCESS-LOT-1',
      outgoing: 'COMPLETED-LOT-1',
    },
    {
      incoming: 'DISPATCHED-LOT-2',
      current: 'IN_PROCESS-LOT-2',
      outgoing: 'COMPLETED-LOT-2',
    },
    {
      incoming: 'READY-LOT-0',
      current: 'IN_STORAGE-LOT-0',
      outgoing: 'CANCELLED-LOT-0',
    },
    { incoming: 'READY-LOT-1' },
    { incoming: 'READY-LOT-2' },
    { incoming: 'AT_STATION-LOT-0' },
    { incoming: 'AT_STATION-LOT-1' },
    { incoming: 'AT_STATION-LOT-2' },
    { incoming: 'DISPATCHED-LOT-0' },
  ]) {
    await act(async () => {
      vi.advanceTimersByTime(15000);
    });
    await incoming.findByText(step.incoming);
    if (step.current) await current.findByText(step.current);
    if (step.outgoing) await outgoing.findByText(step.outgoing);
  }
  expect(apiClient.get).toHaveBeenCalledWith(
    'displays/lots',
    expect.objectContaining({
      params: { status: 'READY', page: 0, size: 3, search: '' },
    }),
  );
});

it('shows storage locations and paused process states without lot weight or invented timing data', async () => {
  const original = vi.mocked(apiClient.get).getMockImplementation()!;
  vi.mocked(apiClient.get).mockImplementation(async (url, config) => {
    if (url !== 'displays/lots') return original(url, config);
    const query = config!.params as ProductionLotsQuery;
    const lot = {
      ...dashboardLot,
      status: query.status,
      quantity: null,
      current_location_type: 'STORAGE',
      location_label: 'Storage Unit ST-001',
      current_process_status: 'PAUSED',
    };
    return {
      status: 200,
      data: {
        items: query.status === 'IN_PROCESS' ? [lot] : [],
        page: query.page,
        size: query.size,
        totalElements: query.status === 'IN_PROCESS' ? 1 : 0,
      },
    };
  });
  renderWithProviders(<FactoryTvView onExit={vi.fn()} />);
  const card = within(
    await screen.findByRole('article', { name: dashboardLot.lot_number }),
  );
  expect(card.queryByText(/Quantity unavailable/)).not.toBeInTheDocument();
  expect(card.getByText('Storage Unit ST-001')).toBeVisible();
  expect(card.getByTestId('ShoppingCartOutlinedIcon')).toBeVisible();
  expect(card.getByText('in process')).toBeVisible();
  expect(card.queryByText('paused')).not.toBeInTheDocument();
  expect(card.getByRole('progressbar')).toHaveAttribute(
    'aria-valuenow',
    String(dashboardLot.progress_percent),
  );
  expect(
    screen.queryByText(/ETA|Elapsed|Planned|Delayed/),
  ).not.toBeInTheDocument();
  expect(await screen.findByText('No in transit lots')).toBeVisible();
});

it('omits lot weight and retains TV view when fullscreen is unsupported', async () => {
  const user = userEvent.setup();
  const exit = vi.fn();
  renderWithProviders(<FactoryTvView onExit={exit} />);
  await screen.findByText('IN_PROCESS-LOT-0');
  expect(
    within(
      screen.getByRole('region', { name: 'Current progress' }),
    ).queryByText(/200 kg/),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Fullscreen' }));
  expect(
    await screen.findByText(
      'Fullscreen is unavailable. TV view remains active.',
    ),
  ).toBeVisible();
  expect(exit).not.toHaveBeenCalled();
});

it('rejects a server response that ignores a requested display status', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({
    status: 200,
    data: { items: [dashboardLot], page: 0, size: 3, totalElements: 1 },
  });
  await expect(
    getDisplayLots({ status: 'COMPLETED', page: 0, size: 3, search: '' }),
  ).rejects.toMatchObject({ failure: { kind: 'invalidResponse' } });
});

it('cycles to other populated statuses after the last page without requiring TV interaction', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  renderWithProviders(<FactoryTvView onExit={vi.fn()} />);
  await screen.findByText('IN_PROCESS-LOT-0');
  await act(async () => {
    vi.advanceTimersByTime(15000);
  });
  await screen.findByText('IN_PROCESS-LOT-1');
  await act(async () => {
    vi.advanceTimersByTime(15000);
  });
  await screen.findByText('IN_PROCESS-LOT-2');
  await act(async () => {
    vi.advanceTimersByTime(15000);
  });
  await screen.findByText('IN_STORAGE-LOT-0');
  expect(
    within(
      screen.getByRole('region', { name: 'Current progress' }),
    ).queryByRole('button'),
  ).not.toBeInTheDocument();
});

it('colors badges by lot status rather than process status, independently of route progress', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const original = vi.mocked(apiClient.get).getMockImplementation()!;
  const percentages = [0, 25, 50, 75];
  vi.mocked(apiClient.get).mockImplementation(async (url, config) => {
    if (url !== 'displays/lots') return original(url, config);
    const query = config!.params as ProductionLotsQuery;
    const items =
      query.status === 'IN_PROCESS'
        ? percentages.map((progress, index) => ({
            ...dashboardLot,
            id: displayUuid(index + 100),
            lot_number: `PROGRESS-${progress}`,
            progress_percent: progress,
            current_process_status: index === 3 ? 'PAUSED' : 'IN_PROGRESS',
          }))
        : query.status === 'COMPLETED'
          ? [
              {
                ...dashboardLot,
                id: displayUuid(200),
                lot_number: 'COMPLETED-100',
                status: 'COMPLETED',
                progress_percent: 100,
              },
            ]
          : [];
    return {
      status: 200,
      data: {
        items: items.slice(
          query.page * query.size,
          (query.page + 1) * query.size,
        ),
        page: query.page,
        size: query.size,
        totalElements: items.length,
      },
    };
  });
  renderWithProviders(<FactoryTvView onExit={vi.fn()} />);
  for (const [index, band] of ['low', 'early', 'mid'].entries()) {
    const card = await screen.findByRole('article', {
      name: `PROGRESS-${percentages[index]}`,
    });
    const bar = within(card).getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', String(percentages[index]));
    expect(bar.parentElement?.parentElement).toHaveAttribute(
      'data-progress-band',
      band,
    );
  }
  const running = within(
    screen.getByRole('article', { name: 'PROGRESS-0' }),
  ).getByText('in process');
  const runningColor = getComputedStyle(
    running.closest('.MuiChip-root')!,
  ).backgroundColor;
  const completed = within(
    await screen.findByRole('article', { name: 'COMPLETED-100' }),
  );
  expect(
    completed.getByRole('progressbar').parentElement?.parentElement,
  ).toHaveAttribute('data-progress-band', 'high');
  expect(
    screen.queryByLabelText('Route progress color bands'),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText('Next page in: 15 sec').closest('header'),
  ).not.toBeNull();
  expect(document.querySelector('.tv-footer')).toBeNull();
  await act(async () => {
    vi.advanceTimersByTime(15000);
  });
  const pausedCard = within(
    await screen.findByRole('article', { name: 'PROGRESS-75' }),
  );
  const paused = pausedCard.getByText('in process');
  expect(
    pausedCard.getByRole('progressbar').parentElement?.parentElement,
  ).toHaveAttribute('data-progress-band', 'high');
  expect(
    getComputedStyle(paused.closest('.MuiChip-root')!).backgroundColor,
  ).toBe(runningColor);
});

it('preserves full identifiers and values for long lot-card labels', async () => {
  const original = vi.mocked(apiClient.get).getMockImplementation()!;
  const lot = {
    ...dashboardLot,
    lot_number: 'LOT-2026-CUSTOMER-PRODUCTION-BATCH-000001',
    style_number: 'STYLE-CUSTOMER-PRODUCT-CONFIGURATION-00001',
    current_process: 'Extended washing and finishing process description',
    location_label:
      'Production storage and processing location with an extended name',
    quantity: 12345678,
    progress_percent: 99.99,
  };
  vi.mocked(apiClient.get).mockImplementation(async (url, config) => {
    if (url !== 'displays/lots') return original(url, config);
    const query = config!.params as ProductionLotsQuery;
    const items = query.status === 'IN_PROCESS' ? [lot] : [];
    return {
      status: 200,
      data: {
        items,
        page: query.page,
        size: query.size,
        totalElements: items.length,
      },
    };
  });
  renderWithProviders(<FactoryTvView onExit={vi.fn()} />);
  const card = within(
    await screen.findByRole('article', { name: lot.lot_number }),
  );
  expect(card.getByTitle(lot.lot_number)).toHaveTextContent(lot.lot_number);
  expect(card.getByTitle(lot.lot_number)).toHaveClass('station-card-line');
  expect(card.queryByText(lot.style_number)).not.toBeInTheDocument();
  expect(card.getByTitle(lot.location_label)).toHaveTextContent(
    lot.location_label,
  );
  expect(card.getByTitle(lot.location_label)).toHaveClass('station-card-line');
  expect(
    card
      .getByText(
        `Route · ${lot.completed_processes}/${lot.total_processes} steps`,
      )
      .closest('.tv-route-caption'),
  ).not.toBeNull();
  expect(card.queryByText(lot.current_process)).not.toBeInTheDocument();
  const statusRow = card.getByText('in process').closest('.tv-lot-bottom');
  expect(statusRow).not.toBeNull();
  expect(statusRow).toContainElement(card.getByRole('progressbar'));
  expect(card.queryByText(/kg/)).not.toBeInTheDocument();
  expect(card.getByText('99.99%')).toBeVisible();
  expect(card.getByRole('progressbar')).toHaveAttribute(
    'aria-valuenow',
    '99.99',
  );
});

it('refreshes cards quietly and keeps the selected status until the shared rotation', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  renderWithProviders(<FactoryTvView onExit={vi.fn()} />);
  const card = await screen.findByRole('article', { name: 'IN_PROCESS-LOT-0' });
  const panel = card.parentElement;
  const countdown = document.querySelector('.tv-countdown > div');
  const original = vi.mocked(apiClient.get).getMockImplementation()!;
  let finishRefresh: (() => void) | undefined;
  let deferRefresh = true;
  vi.mocked(apiClient.get).mockImplementation(async (url, config) => {
    if (url === 'displays/factory-summary')
      return {
        status: 200,
        data: {
          ...dashboardResponse,
          lots: dashboardResponse.lots.map((item) =>
            item.status === 'IN_PROCESS' ? { ...item, count: 0 } : item,
          ),
        },
      };
    const query = config?.params as ProductionLotsQuery;
    if (
      url === 'displays/lots' &&
      query.status === 'IN_PROCESS' &&
      query.page === 0 &&
      deferRefresh
    ) {
      deferRefresh = false;
      await new Promise<void>((resolve) => {
        finishRefresh = resolve;
      });
      const result = (await original(url, config)) as {
        status: number;
        data: ApiPage<typeof dashboardLot>;
      };
      return {
        ...result,
        data: {
          ...result.data,
          items: result.data.items.map((item: typeof dashboardLot) => ({
            ...item,
            progress_percent: 50,
          })),
        },
      };
    }
    return original(url, config);
  });
  await act(async () => {
    vi.advanceTimersByTime(5000);
  });
  expect(finishRefresh).toBeDefined();
  expect(screen.getByRole('article', { name: 'IN_PROCESS-LOT-0' })).toBe(card);
  expect(card.parentElement).toBe(panel);
  expect(
    screen.queryByLabelText('Loading current progress'),
  ).not.toBeInTheDocument();
  expect(screen.getByText('Next page in: 10 sec')).toBeVisible();
  expect(document.querySelector('.tv-countdown > div')).toBe(countdown);
  await act(async () => {
    finishRefresh!();
  });
  await waitFor(() =>
    expect(within(card).getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '50',
    ),
  );
  expect(card.parentElement).toBe(panel);
  expect(panel).not.toHaveClass('tv-page-enter');
  await act(async () => {
    vi.advanceTimersByTime(10000);
  });
  const next = await screen.findByRole('article', { name: 'IN_PROCESS-LOT-1' });
  expect(next.parentElement).not.toBe(panel);
  expect(next.parentElement).toHaveClass('tv-page-enter');
  expect(screen.getByText('Next page in: 15 sec')).toBeVisible();
  expect(document.querySelector('.tv-countdown > div')).not.toBe(countdown);
});

it('does not jump to another page when a background refresh reduces the page count', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  renderWithProviders(<FactoryTvView onExit={vi.fn()} />);
  await screen.findByText('IN_PROCESS-LOT-0');
  for (const page of [1, 2]) {
    await act(async () => {
      vi.advanceTimersByTime(15000);
    });
    await screen.findByText(`IN_PROCESS-LOT-${page}`);
  }
  const original = vi.mocked(apiClient.get).getMockImplementation()!;
  vi.mocked(apiClient.get).mockImplementation(async (url, config) => {
    const result = (await original(url, config)) as {
      status: number;
      data: ApiPage<typeof dashboardLot>;
    };
    const query = config?.params as ProductionLotsQuery;
    if (url === 'displays/lots' && query.status === 'IN_PROCESS')
      return {
        ...result,
        data: { ...result.data, items: [], totalElements: 1 },
      };
    return result;
  });
  vi.mocked(apiClient.get).mockClear();
  await act(async () => {
    vi.advanceTimersByTime(5000);
  });
  await screen.findByText('This page has cleared. Next page shortly.');
  expect(apiClient.get).not.toHaveBeenCalledWith(
    'displays/lots',
    expect.objectContaining({
      params: expect.objectContaining({ status: 'IN_PROCESS', page: 0 }),
    }),
  );
  expect(screen.getByText('Next page in: 10 sec')).toBeVisible();
  await act(async () => {
    vi.advanceTimersByTime(10000);
  });
  await screen.findByText('IN_STORAGE-LOT-0');
});

it('includes draft lots in incoming counts and automatic status rotation', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const original = vi.mocked(apiClient.get).getMockImplementation()!;
  vi.mocked(apiClient.get).mockImplementation(async (url, config) => {
    if (url === 'displays/factory-summary')
      return {
        status: 200,
        data: {
          ...dashboardResponse,
          lots: [...dashboardResponse.lots, { status: 'DRAFT', count: 1 }],
        },
      };
    const result = (await original(url, config)) as {
      status: number;
      data: ApiPage<typeof dashboardLot>;
    };
    if (url === 'displays/lots')
      return { ...result, data: { ...result.data, totalElements: 1 } };
    return result;
  });
  renderWithProviders(<FactoryTvView onExit={vi.fn()} />);
  const incoming = within(
    screen.getByRole('region', { name: 'Incoming lots' }),
  );
  await incoming.findByText('DISPATCHED-LOT-0');
  expect(incoming.getByText('Draft')).toBeVisible();
  expect(incoming.getByText('5', { exact: true })).toBeVisible();
  for (const status of ['READY', 'AT_STATION', 'DRAFT']) {
    await act(async () => {
      vi.advanceTimersByTime(15000);
    });
    await incoming.findByText(`${status}-LOT-0`);
  }
  const draft = within(incoming.getByRole('article', { name: 'DRAFT-LOT-0' }));
  expect(draft.getByText('draft', { exact: true })).toBeVisible();
  expect(apiClient.get).toHaveBeenCalledWith(
    'displays/lots',
    expect.objectContaining({
      params: { status: 'DRAFT', page: 0, size: 3, search: '' },
    }),
  );
});
