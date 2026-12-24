import { beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { displayUuid } from '../../test/display';
import {
  stationId,
  stationStyleId,
  stationOverview,
  stationLot,
  stationPage,
} from '../../test/stationDisplay';
import { getStationOverview, getStationQueue } from './stationDisplayApi';
import { stationQueues, type StationQueueQuery } from './stationDisplayTypes';

beforeEach(() => vi.restoreAllMocks());
it('uses the station overview GET contract and validates its initial size-four queues', async () => {
  const get = vi
    .spyOn(apiClient, 'get')
    .mockResolvedValue({ status: 200, data: stationOverview });
  const signal = new AbortController().signal;
  await expect(
    getStationOverview(stationId, undefined, signal),
  ).resolves.toEqual(stationOverview);
  expect(get).toHaveBeenCalledWith(
    `displays/stations/${stationId}/overview`,
    expect.objectContaining({ params: {}, signal }),
  );
});
it('applies the same optional style to overview and all queues', async () => {
  const data = {
    ...stationOverview,
    scope: {
      styleId: stationStyleId,
      styleNumber: 'STY-001',
      productReference: 'STY-001',
      label: 'STY-001',
    },
  };
  const get = vi
    .spyOn(apiClient, 'get')
    .mockResolvedValue({ status: 200, data });
  await expect(
    getStationOverview(stationId, stationStyleId),
  ).resolves.toMatchObject({ scope: data.scope });
  expect(get).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ params: { styleId: stationStyleId } }),
  );
  get.mockResolvedValue({ status: 200, data: stationPage('CURRENT') });
  const query: StationQueueQuery = {
    queue: 'CURRENT',
    styleId: stationStyleId,
    delayed: true,
    search: 'LOT',
    page: 0,
    size: 2,
  };
  await getStationQueue(stationId, query);
  expect(get).toHaveBeenLastCalledWith(
    `displays/stations/${stationId}/lots`,
    expect.objectContaining({ params: query }),
  );
});
it.each(stationQueues)(
  'accepts independent %s pages, including elapsed/planned percentages over 100',
  async (queue) => {
    const data = stationPage(queue, 1, 2);
    vi.spyOn(apiClient, 'get').mockResolvedValue({ status: 200, data });
    await expect(
      getStationQueue(stationId, { queue, page: 1, size: 2, search: '' }),
    ).resolves.toEqual(data);
  },
);
it('accepts nullable timing, quantity, process and route neighbors', async () => {
  const item = {
    ...stationLot('CURRENT'),
    quantity: null,
    process: null,
    previousStation: null,
    nextStation: null,
    activeMachines: [],
    workStatus: 'STORED',
    location: {
      type: 'STORAGE',
      id: displayUuid(15),
      code: 'U1',
      name: 'Storage unit 1',
    },
    timing: {
      plannedDurationSeconds: null,
      activeElapsedSeconds: null,
      delaySeconds: null,
      elapsedPlannedPercent: null,
      waitingSeconds: null,
    },
  };
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: { items: [item], page: 0, size: 2, totalElements: 1 },
  });
  await expect(
    getStationQueue(stationId, {
      queue: 'CURRENT',
      page: 0,
      size: 2,
      search: '',
    }),
  ).resolves.toMatchObject({ items: [item] });
});
it.each([
  { lotId: 'invalid' },
  { queue: 'INCOMING' },
  { lotStatus: 'UNKNOWN' },
  { lotStatus: 'CANCELLED' },
  { workStatus: 'RUNNING' },
  { stationOutcome: 'DONE' },
  { quantity: -1 },
  { timing: { ...stationLot('CURRENT').timing, elapsedPlannedPercent: -1 } },
  { timing: { ...stationLot('CURRENT').timing, plannedDurationSeconds: 0 } },
  { activeMachines: [{ id: 'invalid', name: 'Machine' }] },
  { etaAt: 'not-a-date' },
])('rejects malformed station card contracts: %j', async (patch) => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: {
      items: [{ ...stationLot('CURRENT'), ...patch }],
      page: 0,
      size: 2,
      totalElements: 1,
    },
  });
  await expect(
    getStationQueue(stationId, {
      queue: 'CURRENT',
      page: 0,
      size: 2,
      search: '',
    }),
  ).rejects.toMatchObject({ failure: { kind: 'invalidResponse' } });
});
it.each([
  { station: { ...stationOverview.station, id: displayUuid(70) } },
  { scope: { ...stationOverview.scope, styleId: stationStyleId } },
  { summary: { ...stationOverview.summary, targetQuantity: -1 } },
  { alerts: { ...stationOverview.alerts, delayedLotCount: 20 } },
  {
    queues: {
      ...stationOverview.queues,
      current: stationPage('CURRENT', 0, 2),
    },
  },
])('rejects inconsistent station overviews: %j', async (patch) => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: { ...stationOverview, ...patch },
  });
  await expect(getStationOverview(stationId)).rejects.toMatchObject({
    failure: { kind: 'invalidResponse' },
  });
});
it.each([
  { queue: 'UNKNOWN' },
  { page: -1 },
  { size: 101 },
  { search: 'x'.repeat(201) },
  { processId: displayUuid(5) },
])('rejects unsupported station requests before sending: %j', async (patch) => {
  const get = vi.spyOn(apiClient, 'get');
  await expect(
    getStationQueue(stationId, {
      queue: 'CURRENT',
      page: 0,
      size: 2,
      search: '',
      ...patch,
    } as StationQueueQuery),
  ).rejects.toMatchObject({ failure: { kind: 'invalidRequest' } });
  expect(get).not.toHaveBeenCalled();
});
it.each([401, 403, 404, 503])(
  'preserves backend station HTTP %s errors',
  async (status) => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      status,
      data: { detail: 'Station unavailable' },
    });
    await expect(getStationOverview(stationId)).rejects.toMatchObject({
      failure: { status, message: 'Station unavailable' },
    });
  },
);

it('accepts decimal quantities and separate mixed unit station totals', async () => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: {
      ...stationOverview,
      summary: {
        ...stationOverview.summary,
        targetQuantity: null,
        completedQuantity: null,
        pendingQuantity: null,
        skippedQuantity: null,
        quantityTotals: [
          {
            quantityUnit: 'KG',
            targetQuantity: 91.67,
            completedQuantity: 0,
            pendingQuantity: 91.67,
            skippedQuantity: 0,
          },
          {
            quantityUnit: 'PIECES',
            targetQuantity: 3,
            completedQuantity: 0,
            pendingQuantity: 3,
            skippedQuantity: 0,
          },
        ],
      },
    },
  });
  await expect(getStationOverview(stationId)).resolves.toMatchObject({
    summary: {
      targetQuantity: null,
      quantityTotals: [{ targetQuantity: 91.67 }, { targetQuantity: 3 }],
    },
  });
});
