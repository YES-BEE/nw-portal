import type { LotResponse, LotStyleOption } from '../features/lots/types';

export const lotResponse: LotResponse = {
  id: 'lot-id',
  style_id: 'style-id',
  style_number: 'STY-001',
  lot_number: 'LOT-001',
  quantity: 200,
  quantity_unit: 'KG',
  status: 'READY',
  current_route_sequence: 1,
  current_location_type: 'TRANSIT',
  current_location_id: null,
  created_at: '2026-11-12T09:00:00Z',
  completed_at: null,
  version: 0,
  trolley_id: null,
  trolley_code: null,
};
export const lotStyleOption: LotStyleOption = {
  id: lotResponse.style_id,
  style_number: lotResponse.style_number,
  description: null,
  status: 'RELEASED',
  quantity_unit: 'KG',
};
export const lotBatchResponse = { createdCount: 1, items: [lotResponse] };
const lotQcResponse = {
  id: 'hidden-qc-id',
  lot_id: lotResponse.id,
  outcome: 'PARTIAL_REJECT',
  inspected_quantity: 200,
  good_quantity: 198,
  rejected_quantity: 2,
  reason: 'Two damaged pieces',
  operator_id: 'hidden-qc-operator-id',
  completed_at: '2026-11-12T11:30:00Z',
};

export const lotJourneyResponse = {
  qualityAvailable: true,
  summary: {
    ...lotResponse,
    original_quantity: 200,
    group_reference: 'STY-001-G01',
    revision: 0,
    confirmed_location: 'Trolley TR-01',
    location_note: null,
    destination: 'Washing',
  },
  route: [],
  removedSteps: [],
  visits: [],
  events: [
    {
      id: 'release',
      type: 'PRODUCTION_RELEASED',
      occurredAt: lotResponse.created_at,
      actor: 'Configurator',
      visitId: null,
      executionId: null,
      station: null,
      process: null,
      resource: null,
      fromLocation: null,
      toLocation: null,
      reason: null,
      detail: {},
    },
  ],
  timing: {
    asOf: lotResponse.created_at,
    cycleSeconds: null,
    recordedElapsedSeconds: 0,
    measuredSeconds: 0,
    unmeasuredSeconds: 0,
    categories: { PREPARATION: 0 },
    intervals: [],
    finalUnloadingRecorded: false,
    missingEvents: ['FINAL_UNLOADING'],
  },
  groupLots: [],
  quality: [{ ...lotQcResponse, operator_name: 'Operator' }],
};
