import { beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { displayLot, displaySummary, displayUuid } from '../../test/display';
import { getDisplayLots, getFactoryDisplay } from './dashboardApi';
import { displayLotStatuses, type DisplayLotsQuery } from './displayContract';

const query: DisplayLotsQuery = { page: 0, size: 3, search: '' };
const page = (item = displayLot) => ({
  items: [item],
  ...query,
  totalElements: 1,
});
beforeEach(() => vi.restoreAllMocks());

it('sends the display GET contract with singular UUID filters and abort support', async () => {
  const get = vi
    .spyOn(apiClient, 'get')
    .mockResolvedValue({ status: 200, data: page() });
  const signal = new AbortController().signal;
  const filters: DisplayLotsQuery = {
    ...query,
    search: 'Wash',
    status: 'IN_PROCESS',
    routeScope: 'ANY',
    lotId: displayLot.id,
    styleId: displayLot.style_id,
    stationId: displayUuid(3),
    processId: displayUuid(5),
  };
  await expect(getDisplayLots(filters, signal)).resolves.toMatchObject({
    items: [displayLot],
  });
  expect(get).toHaveBeenCalledWith(
    'displays/lots',
    expect.objectContaining({ params: filters, signal }),
  );
});

it.each(displayLotStatuses)('accepts backend lot status %s', async (status) => {
  const item = { ...displayLot, status };
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: page(item),
  });
  await expect(getDisplayLots({ ...query, status })).resolves.toMatchObject({
    items: [item],
  });
});

it.each([
  { id: 'invalid-uuid' },
  { style_id: 'invalid-uuid' },
  { current_station_id: 'invalid-uuid' },
  { current_process_id: 'invalid-uuid' },
  { current_location_id: 'invalid-uuid' },
  { status: 'UNKNOWN' },
  { current_process_status: 'RUNNING' },
  { current_location_type: 'WAREHOUSE' },
  { current_process_status: undefined },
  { current_location_type: undefined },
  { quantity: -1 },
  { quantity: 1.5 },
  { progress_percent: 101 },
  { completed_processes: 4, total_processes: 3 },
])('rejects malformed display lot fields: %j', async (patch) => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: page({ ...displayLot, ...patch } as typeof displayLot),
  });
  await expect(getDisplayLots(query)).rejects.toMatchObject({
    failure: { kind: 'invalidResponse' },
  });
});

it('accepts nullable unplaced draft fields without fabricating values', async () => {
  const item = {
    ...displayLot,
    status: 'DRAFT',
    quantity: null,
    current_route_sequence: null,
    current_station: null,
    current_station_id: null,
    current_process: null,
    current_process_id: null,
    current_process_status: null,
    location_label: null,
    current_location_type: null,
    current_location_id: null,
    completed_processes: 0,
    total_processes: 0,
    progress_percent: 0,
  };
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: page(item as typeof displayLot),
  });
  await expect(
    getDisplayLots({ ...query, status: 'DRAFT' }),
  ).resolves.toMatchObject({ items: [item] });
});

it.each([
  { page: -1 },
  { page: 2147483648 },
  { size: 0 },
  { size: 101 },
  { size: 1.5 },
  { search: 'a'.repeat(201) },
  { status: 'UNKNOWN' },
  { routeScope: 'ALL' },
  { lotId: 'invalid-uuid' },
  { styleId: 'invalid-uuid' },
  { stationId: 'invalid-uuid' },
  { processId: 'invalid-uuid' },
  { lotIds: [displayLot.id] },
  { styleIds: [displayLot.style_id] },
])('rejects unsupported display requests before sending: %j', async (patch) => {
  const get = vi.spyOn(apiClient, 'get');
  await expect(
    getDisplayLots({ ...query, ...patch } as DisplayLotsQuery),
  ).rejects.toMatchObject({ failure: { kind: 'invalidRequest' } });
  expect(get).not.toHaveBeenCalled();
});

it.each([
  { lots: [{ status: 'UNKNOWN', count: 1 }] },
  { styles: [{ status: 'UNKNOWN', count: 1 }] },
  {
    metrics: {
      ...displaySummary.metrics,
      highestStationWorkload: {
        ...displaySummary.metrics.highestStationWorkload,
        id: 'invalid-uuid',
      },
    },
  },
  {
    stations: {
      ...displaySummary.stations,
      items: [{ ...displaySummary.stations.items[0], id: 'invalid-uuid' }],
    },
  },
])('rejects invalid display summary enums and UUIDs: %j', async (patch) => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: { ...displaySummary, ...patch },
  });
  await expect(getFactoryDisplay()).rejects.toMatchObject({
    failure: { kind: 'invalidResponse' },
  });
});

it('accepts complete display summaries including draft counts', async () => {
  const data = {
    ...displaySummary,
    lots: [...displaySummary.lots, { status: 'DRAFT', count: 1 }],
  };
  vi.spyOn(apiClient, 'get').mockResolvedValue({ status: 200, data });
  await expect(getFactoryDisplay()).resolves.toMatchObject({ lots: data.lots });
});
