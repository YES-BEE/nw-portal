import { apiClient } from '../../api/client';
import { readApiPage } from '../../api/collections';
import { DashboardError, dashboardRequest } from './dashboardApi';
import {
  displayLotStatuses,
  displayLocationTypes,
  displayProcessStatuses,
  isContractValue,
  isUuid,
} from './displayContract';
import {
  stationQueues,
  stationWorkStatuses,
  type StationReference,
  type StationDisplayLot,
  type StationDisplayOverview,
  type StationQueue,
  type StationQueueQuery,
} from './stationDisplayTypes';

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string =>
  typeof value === 'string' && !!value.trim();
const nullableText = (value: unknown) =>
  value === null || typeof value === 'string';
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const amount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const nullableCount = (value: unknown) => value === null || count(value);
const sameId = (value: unknown, expected: string) =>
  isUuid(value) && value.toLowerCase() === expected.toLowerCase();
const timestamp = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
    value,
  ) &&
  Number.isFinite(Date.parse(value));
const invalid = (): never => {
  throw new DashboardError({ kind: 'invalidResponse', action: 'retry' });
};
const invalidRequest = (): never => {
  throw new DashboardError({ kind: 'invalidRequest', action: 'none' });
};
const options = (signal?: AbortSignal) => ({
  signal,
  timeout: 10000,
  validateStatus: () => true,
});
function selection(stationId: string, styleId?: string) {
  if (!isUuid(stationId) || (styleId !== undefined && !isUuid(styleId)))
    invalidRequest();
}
function station(value: unknown): value is StationReference {
  return (
    object(value) &&
    isUuid(value.id) &&
    text(value.code) &&
    typeof value.name === 'string'
  );
}
function lot(value: unknown): value is StationDisplayLot {
  if (!object(value)) return false;
  const location = value.location,
    process = value.process,
    timing = value.timing;
  return (
    isUuid(value.lotId) &&
    isUuid(value.visitId) &&
    isUuid(value.styleId) &&
    text(value.lotNumber) &&
    text(value.styleNumber) &&
    (value.quantity === null ||
      (amount(value.quantity) && value.quantity > 0)) &&
    isContractValue(displayLotStatuses, value.lotStatus) &&
    !['COMPLETED', 'CANCELLED'].includes(value.lotStatus) &&
    isContractValue(stationQueues, value.queue) &&
    isContractValue(stationWorkStatuses, value.workStatus) &&
    isContractValue(
      ['PENDING', 'COMPLETED', 'SKIPPED'],
      value.stationOutcome,
    ) &&
    object(location) &&
    (location.type === null ||
      isContractValue(displayLocationTypes, location.type)) &&
    (location.id === null || isUuid(location.id)) &&
    nullableText(location.code) &&
    nullableText(location.name) &&
    (process === null ||
      (object(process) &&
        isUuid(process.executionId) &&
        isUuid(process.processId) &&
        text(process.code) &&
        text(process.name) &&
        isContractValue(displayProcessStatuses, process.status))) &&
    Array.isArray(value.activeMachines) &&
    value.activeMachines.every(
      (machine) => object(machine) && isUuid(machine.id) && text(machine.name),
    ) &&
    new Set(value.activeMachines.map((machine) => machine.id)).size ===
      value.activeMachines.length &&
    (value.previousStation === null || station(value.previousStation)) &&
    (value.nextStation === null || station(value.nextStation)) &&
    object(timing) &&
    (timing.plannedDurationSeconds === null ||
      (count(timing.plannedDurationSeconds) &&
        timing.plannedDurationSeconds > 0)) &&
    [
      timing.activeElapsedSeconds,
      timing.delaySeconds,
      timing.waitingSeconds,
    ].every(nullableCount) &&
    (timing.elapsedPlannedPercent === null ||
      (typeof timing.elapsedPlannedPercent === 'number' &&
        Number.isFinite(timing.elapsedPlannedPercent) &&
        timing.elapsedPlannedPercent >= 0)) &&
    (value.etaAt === null || timestamp(value.etaAt))
  );
}
function readStationQueue(data: unknown, query: StationQueueQuery) {
  return readApiPage(
    data,
    query,
    (item): item is StationDisplayLot =>
      lot(item) &&
      item.queue === query.queue &&
      (query.styleId === undefined || sameId(item.styleId, query.styleId)) &&
      (!query.delayed ||
        (item.queue === 'CURRENT' &&
          (item.timing.delaySeconds ?? 0) > 0 &&
          ['IN_PROGRESS', 'PAUSED', 'BLOCKED'].includes(
            item.process?.status ?? '',
          ))),
    (item) => item.visitId,
    invalid,
  );
}
export async function getStationOverview(
  stationId: string,
  styleId?: string,
  signal?: AbortSignal,
): Promise<StationDisplayOverview> {
  selection(stationId, styleId);
  const data = await dashboardRequest(() =>
    apiClient.get(`displays/stations/${stationId}/overview`, {
      ...options(signal),
      params: styleId ? { styleId } : {},
    }),
  );
  if (
    !object(data) ||
    !station(data.station) ||
    !sameId(data.station.id, stationId) ||
    !object(data.scope) ||
    (styleId
      ? !sameId(data.scope.styleId, styleId)
      : data.scope.styleId !== null) ||
    !nullableText(data.scope.styleNumber) ||
    !nullableText(data.scope.productReference) ||
    !text(data.scope.label) ||
    !object(data.summary) ||
    ![
      'targetQuantity',
      'completedQuantity',
      'skippedQuantity',
      'pendingQuantity',
    ].every(
      (key) =>
        (data.summary as Record<string, unknown>)[key] === null ||
        amount((data.summary as Record<string, unknown>)[key]),
    ) ||
    (data.summary.quantityTotals !== undefined &&
      (!Array.isArray(data.summary.quantityTotals) ||
        !data.summary.quantityTotals.every(
          (row) =>
            object(row) &&
            [null, 'KG', 'PIECES'].includes(
              row.quantityUnit as string | null,
            ) &&
            [
              'targetQuantity',
              'completedQuantity',
              'skippedQuantity',
              'pendingQuantity',
            ].every((key) => amount(row[key])),
        ))) ||
    !['unknownQuantityLotCount', 'inProcessLotCount', 'delayedLotCount'].every(
      (key) => count((data.summary as Record<string, unknown>)[key]),
    ) ||
    !timestamp(data.snapshotAt) ||
    !count(data.refreshIntervalSeconds) ||
    data.refreshIntervalSeconds < 1 ||
    data.refreshIntervalSeconds > 2147483 ||
    !object(data.queues) ||
    !object(data.alerts) ||
    !count(data.alerts.delayedLotCount) ||
    data.alerts.delayedLotCount !== data.summary.delayedLotCount ||
    !Array.isArray(data.alerts.delayedLots) ||
    data.alerts.delayedLots.length > 10 ||
    data.alerts.delayedLots.length > data.alerts.delayedLotCount ||
    data.alerts.truncated !==
      data.alerts.delayedLotCount > data.alerts.delayedLots.length ||
    !data.alerts.delayedLots.every(
      (item) =>
        object(item) &&
        isUuid(item.lotId) &&
        text(item.lotNumber) &&
        count(item.delaySeconds) &&
        item.delaySeconds > 0,
    )
  )
    return invalid();
  const incoming = readStationQueue(data.queues.incoming, {
    page: 0,
    size: 4,
    search: '',
    queue: 'INCOMING',
    styleId,
  });
  const current = readStationQueue(data.queues.current, {
    page: 0,
    size: 4,
    search: '',
    queue: 'CURRENT',
    styleId,
  });
  const readyToDispatch = readStationQueue(data.queues.readyToDispatch, {
    page: 0,
    size: 4,
    search: '',
    queue: 'READY_TO_DISPATCH',
    styleId,
  });
  const items = [...incoming.items, ...current.items, ...readyToDispatch.items];
  if (
    new Set(items.map((item) => item.lotId)).size !== items.length ||
    new Set(data.alerts.delayedLots.map((item) => item.lotId)).size !==
      data.alerts.delayedLots.length
  )
    return invalid();
  return {
    ...data,
    queues: { incoming, current, readyToDispatch },
  } as unknown as StationDisplayOverview;
}
export async function getStationQueue(
  stationId: string,
  query: StationQueueQuery,
  signal?: AbortSignal,
) {
  selection(stationId, query.styleId);
  if (
    !isContractValue(stationQueues, query.queue) ||
    !Number.isInteger(query.page) ||
    query.page < 0 ||
    query.page > 2147483647 ||
    !Number.isInteger(query.size) ||
    query.size < 1 ||
    query.size > 100 ||
    typeof query.search !== 'string' ||
    query.search.trim().length > 200 ||
    (query.delayed !== undefined && typeof query.delayed !== 'boolean') ||
    Object.keys(query).some(
      (key) =>
        !['queue', 'styleId', 'delayed', 'page', 'size', 'search'].includes(
          key,
        ),
    )
  )
    invalidRequest();
  return readStationQueue(
    await dashboardRequest(() =>
      apiClient.get(`displays/stations/${stationId}/lots`, {
        ...options(signal),
        params: query,
      }),
    ),
    query,
  );
}
export function overviewQueue(
  overview: StationDisplayOverview,
  queue: StationQueue,
) {
  return queue === 'INCOMING'
    ? overview.queues.incoming
    : queue === 'CURRENT'
      ? overview.queues.current
      : overview.queues.readyToDispatch;
}
