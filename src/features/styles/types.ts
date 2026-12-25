import type { AllocationRequest, QuantityUnit } from '../lots/lotAllocation';
import type { ApiPage } from '../../api/collections';
export type StyleMode = 'management' | 'own';
export type StyleStatus = 'DRAFT' | 'RELEASED' | 'IN_PRODUCTION' | 'COMPLETED';
export interface StyleResponse {
  id: string;
  style_number: string;
  description: string | null;
  status: StyleStatus;
  released_at: string | null;
  created_at: string;
  created_by: string | null;
  version: number;
  lot_count: number;
  lot_quantity: number | null;
  quantity_unit?: QuantityUnit | null;
  lot_allocation?: unknown;
}
export interface StyleDetailsResponse extends StyleResponse {
  total_quantity: number;
}
export interface StyleProcessDuration {
  processId: string;
  targetDurationSeconds: number | null;
}
export interface CreateStyleRequest {
  quantityUnit?: QuantityUnit;
  allocation?: AllocationRequest;
  styleNumber: string;
  description?: string | null;
  processIds?: string[] | null;
  processes?: StyleProcessDuration[];
  lotCount?: number | null;
  quantity?: number | null;
}
export interface UpdateDraftStyleRequest {
  quantityUnit?: QuantityUnit;
  allocation?: AllocationRequest;
  description?: string | null;
  processIds?: string[];
  processes?: StyleProcessDuration[];
  lotCount: number;
  quantity?: number | null;
}
export interface StyleRouteProcess {
  targetDurationSeconds?: number | null;
  processId: string;
  processCode: string;
  sequence: number;
  stationId: string;
  stationCode: string;
}
export interface StyleRouteEntry {
  sequence: number;
  stationId: string;
  stationCode: string;
  processes: StyleRouteProcess[];
}
export type StyleRouteResponse = StyleRouteEntry[];
export interface StyleRevisionHistoryItem {
  id: string;
  revision_no: number;
  actor_id: string;
  actor_role: string;
  reason: string;
  affected_lot_count: number;
  created_at: string;
}
export type RevisionScope = 'unstarted' | 'in-progress';
export interface StyleRevisionRequest {
  description?: string | null;
  processIds?: string[];
  processes?: StyleProcessDuration[];
  quantity?: number | null;
  reason: string;
}
export interface StyleRevisionResponse {
  revisionId: string;
  revisionNumber: number;
  affectedLots: number;
  scope: 'UNSTARTED' | 'ALL_IN_PROGRESS';
}
export interface StyleProcessOption {
  id: string;
  name: string;
  station_id: string;
  stationNumber: string;
}
export interface StyleLookupsResponse {
  processes: ApiPage<StyleProcessOption>;
}
export interface StylesFailure {
  kind:
    | 'authentication'
    | 'roleChanged'
    | 'access'
    | 'validation'
    | 'invalidRequest'
    | 'notFound'
    | 'conflict'
    | 'service'
    | 'network'
    | 'invalidResponse'
    | 'http';
  action: 'signIn' | 'retry' | 'reload' | 'none';
  message?: string;
  status?: number;
  code?: string;
  fieldErrors?: Partial<
    Record<
      | 'styleNumber'
      | 'description'
      | 'processIds'
      | 'quantity'
      | 'lotCount'
      | 'reason',
      string
    >
  >;
}
