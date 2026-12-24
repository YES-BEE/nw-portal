import { codeLabel } from './lotDetailLabels';

export interface JourneyEvent {
  id: string;
  type: string;
  occurredAt: string;
  actor: string;
  visitId: string | null;
  executionId: string | null;
  station: string | null;
  process: string | null;
  resource: string | null;
  fromLocation: string | null;
  toLocation: string | null;
  reason: string | null;
  detail: Record<string, unknown>;
}
export interface JourneyInterval {
  category: string;
  from: string;
  to: string;
  seconds: number;
  running: boolean;
  startEventId: string | null;
  endEventId: string | null;
}
export interface JourneyStep {
  id: string;
  visit_id: string;
  station_code: string;
  station_name: string;
  visit_sequence: number;
  process_sequence: number;
  process_name: string;
  process_id: string;
  quality: boolean;
  status: string;
  started_at: string | null;
  completed_at: string | null;
}
export interface JourneyVisit {
  id: string;
  station_name: string;
  station_code: string;
  sequence_no: number;
  status: string;
  dispatched_at: string | null;
  received_at: string | null;
  completed_at: string | null;
  events: JourneyEvent[];
}
export interface JourneySummary {
  id: string;
  lot_number: string;
  style_number: string;
  style_name: string | null;
  quantity: number | null;
  original_quantity: number | null;
  quantity_unit: string | null;
  group_reference: string | null;
  revision: number;
  status: string;
  created_at: string;
  completed_at: string | null;
  confirmed_location: string;
  location_note: string | null;
  destination: string | null;
  currentProcessName?: string | null;
  nextProcessName?: string | null;
  currentMachineName?: string | null;
  progressPercent?: number;
  completedRouteSteps?: number;
  totalRouteSteps?: number;
}
export interface LotJourney {
  summary: JourneySummary;
  route: JourneyStep[];
  removedSteps: Record<string, unknown>[];
  visits: JourneyVisit[];
  events: JourneyEvent[];
  timing: {
    asOf: string;
    cycleSeconds: number | null;
    recordedElapsedSeconds: number;
    measuredSeconds: number;
    unmeasuredSeconds: number;
    categories: Record<string, number>;
    intervals: JourneyInterval[];
    finalUnloadingRecorded: boolean;
    missingEvents: string[];
  };
  groupLots: Record<string, unknown>[];
  quality: Record<string, unknown>[];
  qualityAvailable: boolean;
}
export interface LotLookupResult {
  resourceType: string;
  resourceId: string;
  code: string;
  active: boolean;
  occupied: boolean;
  tagStatus?: string | null;
  lotId: string | null;
  lotNumber: string | null;
  styleNumber: string | null;
  quantity: number | null;
  quantityUnit: string | null;
  lotStatus: string | null;
  details?: Record<string, unknown>;
}
export function durationLabel(seconds: number | null | undefined) {
  if (seconds == null) return 'Not recorded';
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 3600)}h ${Math.floor((value % 3600) / 60)}m ${value % 60}s`;
}
export function eventLabel(type: string) {
  const names: Record<string, string> = {
    RECEIVED_AND_PLACED: 'Received and placed',
    RECEIVED_COMBINED: 'Receipt recorded (combined operation)',
    DISPATCHED: 'Dispatched to intended destination',
    RECORDED_COMPLETION: 'Completion recorded',
    PRODUCTION_RELEASED: 'Released to production',
  };
  return codeLabel(names[type] ?? type);
}
