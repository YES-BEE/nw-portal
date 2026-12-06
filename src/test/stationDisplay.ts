import type {
  StationDisplayLot,
  StationDisplayOverview,
  StationQueue,
} from '../features/dashboard/stationDisplayTypes';
import { displayUuid } from './display';

export const stationId = displayUuid(3);
export const stationStyleId = displayUuid(2);
export function stationLot(queue: StationQueue, index = 0): StationDisplayLot {
  const offset = queue === 'INCOMING' ? 0 : queue === 'CURRENT' ? 100 : 200;
  const current = queue === 'CURRENT';
  return {
    lotId: displayUuid(1000 + offset + index),
    visitId: displayUuid(2000 + offset + index),
    lotNumber: `${queue}-LOT-${index}`,
    styleId: stationStyleId,
    styleNumber: 'STY-001',
    quantity: 100,
    lotStatus:
      queue === 'INCOMING'
        ? 'DISPATCHED'
        : current
          ? 'IN_PROCESS'
          : 'READY_FOR_DISPATCH',
    queue,
    workStatus:
      queue === 'INCOMING'
        ? 'IN_TRANSIT'
        : current
          ? 'IN_PROGRESS'
          : 'READY_TO_DISPATCH',
    stationOutcome: queue === 'READY_TO_DISPATCH' ? 'COMPLETED' : 'PENDING',
    location: {
      type: current ? 'PROCESS_AREA' : 'TROLLEY',
      id: displayUuid(40),
      code: 'LOC-1',
      name: current ? 'Wash area' : 'Trolley 1',
    },
    process: {
      executionId: displayUuid(3000 + offset + index),
      processId: displayUuid(5),
      code: 'WASH',
      name: 'Washing',
      status: current
        ? 'IN_PROGRESS'
        : queue === 'INCOMING'
          ? 'PENDING'
          : 'COMPLETED',
    },
    activeMachines: current
      ? [{ id: displayUuid(8), name: 'Wash machine 1' }]
      : [],
    previousStation: { id: displayUuid(10), code: 'DRY', name: 'Dry process' },
    nextStation: { id: displayUuid(11), code: 'HD', name: 'Hydro & dry' },
    timing: {
      plannedDurationSeconds: current ? 100 : null,
      activeElapsedSeconds: current ? 125 : null,
      delaySeconds: current ? 25 : null,
      elapsedPlannedPercent: current ? 125 : null,
      waitingSeconds: current ? null : 300,
    },
    etaAt: null,
  };
}
export function stationPage(queue: StationQueue, page = 0, size = 2) {
  return {
    page,
    size,
    totalElements: 5,
    items: Array.from(
      { length: Math.min(size, Math.max(0, 5 - page * size)) },
      (_, index) => stationLot(queue, page * size + index),
    ),
  };
}
export const stationOverview: StationDisplayOverview = {
  station: { id: stationId, code: '03', name: 'Washing' },
  scope: {
    styleId: null,
    styleNumber: null,
    productReference: null,
    label: 'All styles',
  },
  summary: {
    targetQuantity: 1000,
    completedQuantity: 200,
    skippedQuantity: 100,
    pendingQuantity: 700,
    unknownQuantityLotCount: 1,
    inProcessLotCount: 5,
    delayedLotCount: 5,
  },
  alerts: {
    delayedLotCount: 5,
    delayedLots: Array.from({ length: 5 }, (_, index) => ({
      lotId: stationLot('CURRENT', index).lotId,
      lotNumber: stationLot('CURRENT', index).lotNumber,
      delaySeconds: 25,
    })),
    truncated: false,
  },
  queues: {
    incoming: stationPage('INCOMING', 0, 4),
    current: stationPage('CURRENT', 0, 4),
    readyToDispatch: stationPage('READY_TO_DISPATCH', 0, 4),
  },
  snapshotAt: '2026-12-06T10:00:00+05:30',
  refreshIntervalSeconds: 5,
};
