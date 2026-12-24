import type { ApiPage, ListQuery } from '../../api/collections';
import type { DisplayLotStatus } from './displayContract';

export const stationQueues = [
  'INCOMING',
  'CURRENT',
  'READY_TO_DISPATCH',
] as const;
export type StationQueue = (typeof stationQueues)[number];
export const stationWorkStatuses = [
  'IN_TRANSIT',
  'WAITING',
  'IN_PROGRESS',
  'PAUSED',
  'BLOCKED',
  'STORED',
  'READY_TO_DISPATCH',
] as const;
export type StationWorkStatus = (typeof stationWorkStatuses)[number];
export interface StationReference {
  id: string;
  code: string;
  name: string;
}
export interface StationDisplayLot {
  lotId: string;
  visitId: string;
  lotNumber: string;
  styleId: string;
  styleNumber: string;
  quantity: number | null;
  quantityUnit?: string | null;
  lotStatus: DisplayLotStatus;
  queue: StationQueue;
  workStatus: StationWorkStatus;
  stationOutcome: 'PENDING' | 'COMPLETED' | 'SKIPPED';
  location: {
    type: string | null;
    id: string | null;
    code: string | null;
    name: string | null;
  };
  process: {
    executionId: string;
    processId: string;
    code: string;
    name: string;
    status: string;
  } | null;
  activeMachines: { id: string; name: string }[];
  previousStation: StationReference | null;
  nextStation: StationReference | null;
  timing: {
    plannedDurationSeconds: number | null;
    activeElapsedSeconds: number | null;
    delaySeconds: number | null;
    elapsedPlannedPercent: number | null;
    waitingSeconds: number | null;
  };
  etaAt: string | null;
}
export interface StationDisplayOverview {
  station: StationReference;
  scope: {
    styleId: string | null;
    styleNumber: string | null;
    productReference: string | null;
    label: string;
  };
  summary: {
    quantityTotals?: {
      quantityUnit: string | null;
      targetQuantity: number;
      completedQuantity: number;
      skippedQuantity: number;
      pendingQuantity: number;
    }[];
    targetQuantity: number | null;
    completedQuantity: number | null;
    skippedQuantity: number | null;
    pendingQuantity: number | null;
    unknownQuantityLotCount: number;
    inProcessLotCount: number;
    delayedLotCount: number;
  };
  alerts: {
    delayedLotCount: number;
    delayedLots: { lotId: string; lotNumber: string; delaySeconds: number }[];
    truncated: boolean;
  };
  queues: {
    incoming: ApiPage<StationDisplayLot>;
    current: ApiPage<StationDisplayLot>;
    readyToDispatch: ApiPage<StationDisplayLot>;
  };
  snapshotAt: string;
  refreshIntervalSeconds: number;
}
export interface StationQueueQuery extends ListQuery {
  queue: StationQueue;
  styleId?: string;
  delayed?: boolean;
}
