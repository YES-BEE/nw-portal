import type { AllocationRequest, QuantityUnit } from './lotAllocation';
import type { ApiPage, ListQuery } from '../../api/collections';
// ProductionController.LOT_SELECT, shared by list, detail, create, update and cancel.
export interface LotResponse {
  id: string;
  style_id: string;
  style_number: string;
  lot_number: string;
  quantity: number | null;
  quantity_unit?: QuantityUnit | null;
  original_quantity?: number | null;
  group_id?: string | null;
  group_reference?: string | null;
  cancellation_reason?: string | null;
  cancelled_at?: string | null;
  status: string;
  current_route_sequence: number | null;
  current_location_type: string | null;
  current_location_id: string | null;
  storage_unit_code?: string | null;
  created_at: string;
  completed_at: string | null;
  version: number;
  trolley_id: string | null;
  trolley_code: string | null;
}
export interface CreateLotsRequest {
  allocation?: AllocationRequest;
  lotCount?: number | null;
  quantity?: number | null;
}
export interface CreateLotsResponse {
  createdCount: number;
  items: LotResponse[];
}
export interface LotTrolleyRequest {
  trolleyId: string;
}
export interface CancelLotRequest {
  reason: string;
}
export interface UpdateLotRequest {
  quantity: number;
  reason: string;
}
export interface CancelLotResponse extends LotResponse {
  status: 'CANCELLED';
}
export interface LotStyleOption {
  quantity_unit?: QuantityUnit | null;
  id: string;
  style_number: string;
  description: string | null;
  status: 'RELEASED' | 'IN_PRODUCTION' | 'COMPLETED';
}
export interface LotLookupsResponse {
  styles: ApiPage<LotStyleOption>;
}
export interface LotsFailure {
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
      | keyof CreateLotsRequest
      | keyof CancelLotRequest
      | keyof UpdateLotRequest
      | keyof LotTrolleyRequest,
      string
    >
  >;
}
export type LotsQuery = ListQuery;
