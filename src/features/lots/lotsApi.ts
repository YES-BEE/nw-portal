import type { LotAdministration } from './administrationTypes';
import type { LotJourney, LotLookupResult } from './journeyTypes';
import { allocationPreview } from './lotAllocation';
import axios, { type AxiosResponse } from 'axios';
import { apiClient } from '../../api/client';
import {
  collectApiItems,
  readApiPage,
  type ApiPage,
  type ListQuery,
} from '../../api/collections';
import { readProblemDetails, safeApiText } from '../../api/problemDetails';
import type {
  LotResponse,
  CreateLotsRequest,
  CancelLotRequest,
  CancelLotResponse,
  LotStyleOption,
  LotLookupsResponse,
  LotsFailure,
  LotsQuery,
  CreateLotsResponse,
  LotTrolleyRequest,
  UpdateLotRequest,
} from './types';
import type { TrolleyResponse } from '../trolleys/types';
class LotsError extends Error {
  readonly failure: LotsFailure;
  constructor(failure: LotsFailure) {
    super(failure.message);
    this.name = 'LotsError';
    this.failure = failure;
  }
}
export function lotsFailure(error: unknown): LotsFailure {
  return error instanceof LotsError
    ? error.failure
    : { kind: 'network', action: 'retry' };
}
export function parseLotsFailure(data: unknown, status: number): LotsFailure {
  const { problem, message } = readProblemDetails(data);
  const code = safeApiText(problem?.code);
  const kind: LotsFailure['kind'] =
    status === 401
      ? 'authentication'
      : status === 403
        ? code === 'ACCESS_DENIED' &&
          problem?.detail === 'Role changed; log in again'
          ? 'roleChanged'
          : 'access'
        : status === 404 || (status === 409 && code === 'NOT_FOUND')
          ? 'notFound'
          : status === 400
            ? code === 'VALIDATION_FAILED'
              ? 'validation'
              : 'invalidRequest'
            : status === 409
              ? 'conflict'
              : status >= 500 && status <= 599
                ? 'service'
                : 'http';
  const fieldErrors: LotsFailure['fieldErrors'] = {};
  const fields = problem?.fieldErrors;
  if (fields && typeof fields === 'object' && !Array.isArray(fields))
    for (const field of [
      'lotCount',
      'quantity',
      'reason',
      'trolleyId',
    ] as const) {
      const text = safeApiText((fields as Record<string, unknown>)[field]);
      if (text) fieldErrors[field] = text;
    }
  return {
    kind,
    message,
    status,
    code,
    fieldErrors,
    action:
      kind === 'authentication' || kind === 'roleChanged'
        ? 'signIn'
        : kind === 'notFound'
          ? 'reload'
          : kind === 'service' || kind === 'http'
            ? 'retry'
            : 'none',
  };
}
async function request(
  send: () => Promise<AxiosResponse<unknown>>,
): Promise<unknown> {
  let response;
  try {
    response = await send();
  } catch (error: unknown) {
    if (axios.isCancel(error)) throw error;
    if (axios.isAxiosError(error) && error.response)
      throw new LotsError(
        parseLotsFailure(error.response.data, error.response.status),
      );
    throw new LotsError({ kind: 'network', action: 'retry' });
  }
  if (response.status < 200 || response.status >= 300)
    throw new LotsError(parseLotsFailure(response.data, response.status));
  return response.data;
}
const options = (signal?: AbortSignal) => ({
  signal,
  timeout: 10000,
  validateStatus: () => true,
});
const text = (value: unknown): value is string =>
  typeof value === 'string' && !!value.trim();
const integer = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const date = (value: unknown): value is string =>
  text(value) && Number.isFinite(Date.parse(value));
const nullableText = (value: unknown) => value === null || text(value);
function invalid(): never {
  throw new LotsError({ kind: 'invalidResponse', action: 'retry' });
}
function isLot(value: unknown): value is LotResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    ['id', 'style_id', 'style_number', 'lot_number', 'status'].every((key) =>
      text(row[key]),
    ) &&
    (row.quantity === null ||
      (typeof row.quantity === 'number' &&
        Number.isFinite(row.quantity) &&
        row.quantity > 0)) &&
    nullableText(row.trolley_id) &&
    nullableText(row.trolley_code) &&
    (row.trolley_id === null) === (row.trolley_code === null) &&
    (row.current_route_sequence === null ||
      integer(row.current_route_sequence)) &&
    nullableText(row.current_location_type) &&
    nullableText(row.current_location_id) &&
    (row.storage_unit_code === undefined ||
      nullableText(row.storage_unit_code)) &&
    date(row.created_at) &&
    (row.completed_at === null || date(row.completed_at)) &&
    integer(row.version)
  );
}
function single(data: unknown, id?: string): LotResponse {
  if (!isLot(data) || (id && data.id.toLowerCase() !== id.toLowerCase()))
    return invalid();
  return data;
}
export async function getLots(
  query: LotsQuery,
  signal?: AbortSignal,
  styleId?: string,
): Promise<ApiPage<LotResponse>> {
  const path = styleId ? `styles/${encodeURIComponent(styleId)}/lots` : 'lots';
  const page = readApiPage(
    await request(() =>
      apiClient.get<unknown>(path, { ...options(signal), params: query }),
    ),
    query,
    isLot,
    (row) => row.id,
    invalid,
  );
  if (
    styleId &&
    page.items.some(
      (row) => row.style_id.toLowerCase() !== styleId.toLowerCase(),
    )
  )
    return invalid();
  return page;
}
export async function getLot(
  id: string,
  signal?: AbortSignal,
): Promise<LotResponse> {
  return single(
    await request(() =>
      apiClient.get<unknown>(`lots/${encodeURIComponent(id)}`, options(signal)),
    ),
    id,
  );
}
export async function createLots(
  styleId: string,
  body: CreateLotsRequest,
  signal?: AbortSignal,
): Promise<CreateLotsResponse> {
  const data = await request(() =>
    apiClient.post<unknown>(
      `styles/${encodeURIComponent(styleId)}/lots`,
      {
        ...(body.allocation ? { allocation: body.allocation } : {}),
        ...(body.lotCount !== undefined ? { lotCount: body.lotCount } : {}),
        ...(body.quantity !== undefined ? { quantity: body.quantity } : {}),
      },
      { ...options(signal), timeout: 120000 },
    ),
  );
  if (!data || typeof data !== 'object' || Array.isArray(data))
    return invalid();
  const batch = data as Record<string, unknown>;
  if (
    !integer(batch.createdCount) ||
    (!body.allocation && batch.createdCount !== (body.lotCount ?? 1)) ||
    !Array.isArray(batch.items) ||
    batch.items.length !== batch.createdCount ||
    !batch.items.every(isLot) ||
    new Set(batch.items.map((row) => row.id)).size !== batch.items.length ||
    new Set(batch.items.map((row) => row.lot_number)).size !==
      batch.items.length ||
    batch.items.some(
      (row) =>
        row.style_id.toLowerCase() !== styleId.toLowerCase() ||
        (!body.allocation && row.quantity !== (body.quantity ?? null)),
    )
  )
    return invalid();
  if (body.allocation) {
    const expected = allocationPreview({
      quantityUnit: body.allocation.quantityUnit,
      total: String(body.allocation.totalQuantity),
      target: String(body.allocation.targetLotSize),
      mode: body.allocation.mode,
      quantities: (body.allocation.quantities ?? []).map(String),
    });
    if (
      !expected.valid ||
      batch.createdCount !== expected.quantities.length ||
      batch.items.some(
        (row, index) =>
          row.quantity !== expected.quantities[index] ||
          row.quantity_unit !== body.allocation!.quantityUnit,
      )
    )
      return invalid();
  }
  return { createdCount: batch.createdCount, items: batch.items };
}
export async function updateLot(
  id: string,
  body: UpdateLotRequest,
  signal?: AbortSignal,
): Promise<LotResponse> {
  const lot = single(
    await request(() =>
      apiClient.put<unknown>(
        `lots/${encodeURIComponent(id)}`,
        { quantity: body.quantity, reason: body.reason },
        options(signal),
      ),
    ),
    id,
  );
  if (lot.quantity !== body.quantity) return invalid();
  return lot;
}
export async function cancelLot(
  id: string,
  body: CancelLotRequest,
  signal?: AbortSignal,
): Promise<CancelLotResponse> {
  const value = single(
    await request(() =>
      apiClient.post<unknown>(
        `lots/${encodeURIComponent(id)}/cancel`,
        body,
        options(signal),
      ),
    ),
    id,
  );
  if (value.status !== 'CANCELLED') return invalid();
  return { ...value, status: 'CANCELLED' };
}
export async function getLotStyleOptions(
  signal?: AbortSignal,
): Promise<LotStyleOption[]> {
  return collectApiItems(
    async (page) => {
      const data = await request(() =>
        apiClient.get<LotLookupsResponse>('ui/lookups', {
          ...options(signal),
          ...(page ? { params: page } : {}),
        }),
      );
      if (!data || typeof data !== 'object' || Array.isArray(data))
        return invalid();
      return (data as Record<string, unknown>).styles;
    },
    isLotStyleOption,
    (row) => row.id,
    invalid,
  );
}
function isLotStyleOption(value: unknown): value is LotStyleOption {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    text(row.id) &&
    text(row.style_number) &&
    (row.description === null || typeof row.description === 'string') &&
    (row.status === 'RELEASED' ||
      row.status === 'IN_PRODUCTION' ||
      row.status === 'COMPLETED')
  );
}
export async function getLotStyleOptionsPage(
  query: ListQuery,
  signal?: AbortSignal,
): Promise<ApiPage<LotStyleOption>> {
  const data = await request(() =>
    apiClient.get<LotLookupsResponse>('ui/lookups', {
      ...options(signal),
      params: query,
    }),
  );
  if (!data || typeof data !== 'object' || Array.isArray(data))
    return invalid();
  return readApiPage(
    (data as Record<string, unknown>).styles,
    query,
    isLotStyleOption,
    (row) => row.id,
    invalid,
  );
}
export async function getAvailableLotTrolleys(
  signal?: AbortSignal,
): Promise<TrolleyResponse[]> {
  return collectApiItems(
    async (query) =>
      request(() =>
        apiClient.get<unknown>('trolleys/available', {
          ...options(signal),
          params: query || { page: 0, size: 100 },
        }),
      ),
    (value): value is TrolleyResponse => {
      if (!value || typeof value !== 'object' || Array.isArray(value))
        return false;
      const row = value as Record<string, unknown>;
      return (
        text(row.id) &&
        text(row.code) &&
        text(row.status) &&
        row.active === true &&
        integer(row.version)
      );
    },
    (row) => row.id,
    invalid,
  );
}
export async function assignLotTrolley(
  id: string,
  body: LotTrolleyRequest,
  signal?: AbortSignal,
): Promise<LotResponse> {
  const lot = single(
    await request(() =>
      apiClient.put<unknown>(
        `lots/${encodeURIComponent(id)}/trolley`,
        body,
        options(signal),
      ),
    ),
    id,
  );
  if (lot.trolley_id !== body.trolleyId) return invalid();
  return lot;
}
export async function unassignLotTrolley(
  id: string,
  signal?: AbortSignal,
): Promise<LotResponse> {
  const lot = single(
    await request(() =>
      apiClient.delete<unknown>(
        `lots/${encodeURIComponent(id)}/trolley`,
        options(signal),
      ),
    ),
    id,
  );
  if (lot.trolley_id !== null) return invalid();
  return lot;
}

export async function getLotJourney(
  id: string,
  signal?: AbortSignal,
): Promise<LotJourney> {
  const value = await request(() =>
    apiClient.get<unknown>(
      `lots/${encodeURIComponent(id)}/journey`,
      options(signal),
    ),
  );
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return invalid();
  const row = value as LotJourney;
  if (
    typeof row.qualityAvailable !== 'boolean' ||
    !row.summary ||
    row.summary.id !== id ||
    !row.timing ||
    !date(row.timing.asOf) ||
    ![
      'route',
      'removedSteps',
      'visits',
      'events',
      'groupLots',
      'quality',
    ].every((key) =>
      Array.isArray((row as unknown as Record<string, unknown>)[key]),
    ) ||
    !row.events.every(
      (event) =>
        text(event.id) &&
        text(event.type) &&
        date(event.occurredAt) &&
        typeof event.actor === 'string',
    ) ||
    !Object.values(row.timing.categories).every(
      (seconds) =>
        typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0,
    )
  )
    return invalid();
  return row;
}
export async function findLots(
  query: string,
  signal?: AbortSignal,
): Promise<LotLookupResult[]> {
  const value = await request(() =>
    apiClient.get<unknown>('lot-lookup', {
      ...options(signal),
      params: { query },
    }),
  );
  const items =
    value && typeof value === 'object' && 'items' in value
      ? (value as { items: unknown }).items
      : null;
  if (
    !Array.isArray(items) ||
    !items.every(
      (row) =>
        row &&
        typeof row === 'object' &&
        text(row.resourceType) &&
        text(row.resourceId) &&
        text(row.code) &&
        typeof row.active === 'boolean' &&
        typeof row.occupied === 'boolean' &&
        (row.lotId === null || text(row.lotId)),
    )
  )
    return invalid();
  return items as LotLookupResult[];
}

export async function getLotAdministration(
  id: string,
  signal?: AbortSignal,
): Promise<LotAdministration> {
  const data = await request(() =>
    apiClient.get<unknown>(
      `lots/${encodeURIComponent(id)}/administration`,
      options(signal),
    ),
  );
  if (!data || typeof data !== 'object') return invalid();
  const value = data as LotAdministration;
  if (
    !value.permissions ||
    !['cancel', 'resume', 'confirmRemoval'].every(
      (key) =>
        typeof value.permissions[key as keyof typeof value.permissions] ===
        'boolean',
    ) ||
    !integer(value.lotVersion) ||
    !integer(value.styleVersion) ||
    typeof value.routeChanged !== 'boolean' ||
    !value.recordedLocation ||
    typeof value.recordedLocation.known !== 'boolean' ||
    !text(value.recordedLocation.type) ||
    !text(value.recordedLocation.name) ||
    (value.recordedLocation.known && !text(value.recordedLocation.id)) ||
    !Array.isArray(value.resources) ||
    !value.resources.every((r) => text(r.id) && text(r.type) && text(r.name)) ||
    !Array.isArray(value.remainingRoute) ||
    !Array.isArray(value.completedWork) ||
    ![...value.remainingRoute, ...value.completedWork].every(
      (r) => text(r.process_name) && text(r.station_name),
    ) ||
    !(
      value.cancellation === null ||
      (text(value.cancellation?.reason) &&
        date(value.cancellation?.cancelled_at))
    )
  )
    return invalid();
  return value;
}
export async function confirmLotRemoval(
  id: string,
  body: { resourceIds: string[]; version: number; reason: string },
  signal?: AbortSignal,
): Promise<LotResponse> {
  return single(
    await request(() =>
      apiClient.post<unknown>(
        `lots/${encodeURIComponent(id)}/confirm-removal`,
        body,
        options(signal),
      ),
    ),
    id,
  );
}
export async function resumeLotProduction(
  id: string,
  body: {
    version: number;
    styleVersion: number;
    quantity: number | null;
    confirmed: boolean;
    reason: string;
  },
  signal?: AbortSignal,
): Promise<LotResponse> {
  const lot = single(
    await request(() =>
      apiClient.post<unknown>(
        `lots/${encodeURIComponent(id)}/resume-production`,
        body,
        options(signal),
      ),
    ),
    id,
  );
  if (['CANCELLED', 'COMPLETED'].includes(lot.status)) return invalid();
  return lot;
}
