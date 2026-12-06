import type { ListQuery } from '../../api/collections';
import type { RouteScope } from '../../api/productionFilters';

// DomainEnums and DisplayLotFilters in the backend.
export const displayLotStatuses = [
  'DRAFT',
  'READY',
  'DISPATCHED',
  'AT_STATION',
  'IN_STORAGE',
  'IN_PROCESS',
  'READY_FOR_DISPATCH',
  'AT_QC',
  'COMPLETED',
  'CANCELLED',
] as const;
export type DisplayLotStatus = (typeof displayLotStatuses)[number];
export const displayStyleStatuses = [
  'DRAFT',
  'RELEASED',
  'IN_PRODUCTION',
  'COMPLETED',
] as const;
export const displayProcessStatuses = [
  'PENDING',
  'IN_PROGRESS',
  'PAUSED',
  'BLOCKED',
  'SKIPPED',
  'COMPLETED',
] as const;
export const displayLocationTypes = [
  'TROLLEY',
  'PROCESS_AREA',
  'STORAGE',
  'COMPLETED',
  'CANCELLED',
] as const;

export interface DisplayLotsQuery extends ListQuery {
  lotId?: string;
  styleId?: string;
  stationId?: string;
  processId?: string;
  status?: DisplayLotStatus;
  routeScope?: RouteScope;
}

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export const isContractValue = (
  values: readonly string[],
  value: unknown,
): value is string => typeof value === 'string' && values.includes(value);
