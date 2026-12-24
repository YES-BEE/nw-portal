import axios from 'axios';
import type { AxiosResponse } from 'axios';
import { apiClient } from '../../api/client';
import { readProblemDetails } from '../../api/problemDetails';

export type ImportMode = 'CREATE' | 'MATCH';
export type ImportState =
  | 'PROCESSING'
  | 'READY'
  | 'NEEDS_CORRECTION'
  | 'COMMITTING'
  | 'COMMITTED'
  | 'FAILED'
  | 'EXPIRED';
export interface ImportIssue {
  field: string;
  code: string;
  message: string;
  correction: string;
}
export interface ImportRow {
  rowNumber: number;
  code: string;
  tagName: string;
  uid: string;
  issues: ImportIssue[];
}
export interface ImportRows {
  items: ImportRow[];
  page: number;
  size: number;
  totalElements: number;
}
export interface TrolleyImport {
  id: string;
  filename: string;
  mode: ImportMode;
  state: ImportState;
  revision: number;
  totalRows: number;
  readyRows: number;
  errorRows: number;
  processedRows: number;
  plannedCreated?: number;
  plannedRegistered?: number;
  plannedTagged?: number;
  created?: number;
  registered?: number;
  tagged?: number;
  unchanged?: number;
  message?: string | null;
  completedAt?: string | null;
  operator?: string;
}
export interface TrolleySummary {
  total: number;
  available: number;
  occupied: number;
  inactive: number;
  tagged: number;
  pendingUid: number;
}
const options = (signal?: AbortSignal) => ({
  signal,
  timeout: 30000,
  validateStatus: () => true,
});
const invalid = () =>
  new Error('The service returned an unexpected import response. Try again.');
export function checkImportFile(
  file: Pick<File, 'name' | 'size'>,
): string | null {
  if (!file.name.toLowerCase().endsWith('.xlsx'))
    return 'Only Excel .xlsx files are supported. Download the template.';
  if (!file.size || file.size > 500_000_000)
    return 'The Excel file must be non-empty and no larger than 500 MB.';
  return null;
}
async function send(
  request: () => Promise<AxiosResponse<unknown>>,
): Promise<unknown> {
  let response: AxiosResponse<unknown>;
  try {
    response = await request();
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    if (axios.isAxiosError(error) && error.response) response = error.response;
    else
      throw new Error(
        'The connection was interrupted. Check import status before uploading or confirming again.',
        { cause: error },
      );
  }
  if (response.status < 200 || response.status >= 300) {
    let data = response.data;
    if (data instanceof Blob) {
      try {
        data = JSON.parse(await data.text()) as unknown;
      } catch {
        data = null;
      }
    }
    throw new Error(
      readProblemDetails(data).message ||
        (response.status === 413
          ? 'The Excel file must be no larger than 500 MB.'
          : `Import request failed (${response.status}). Try again or contact your administrator.`),
    );
  }
  return response.data;
}
function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}
function batch(value: unknown): TrolleyImport {
  if (
    !isObject(value) ||
    typeof value.id !== 'string' ||
    !value.id ||
    typeof value.filename !== 'string' ||
    !['CREATE', 'MATCH'].includes(String(value.mode)) ||
    ![
      'PROCESSING',
      'READY',
      'NEEDS_CORRECTION',
      'COMMITTING',
      'COMMITTED',
      'FAILED',
      'EXPIRED',
    ].includes(String(value.state)) ||
    !['revision', 'totalRows', 'readyRows', 'errorRows', 'processedRows'].every(
      (key) => count(value[key]),
    )
  )
    throw invalid();
  return value as unknown as TrolleyImport;
}
export async function uploadImport(
  file: File,
  mode: ImportMode,
  signal?: AbortSignal,
  onProgress?: (percent: number) => void,
): Promise<TrolleyImport> {
  const error = checkImportFile(file);
  if (error) throw new Error(error);
  const data = new FormData();
  data.append('file', file);
  return batch(
    await send(() =>
      apiClient.post('trolleys/imports', data, {
        ...options(signal),
        timeout: 0,
        headers: { 'Content-Type': undefined },
        params: { mode },
        onUploadProgress: (event) => {
          if (event.total)
            onProgress?.(
              Math.min(100, Math.round((100 * event.loaded) / event.total)),
            );
        },
      }),
    ),
  );
}
export async function getImport(
  id: string,
  signal?: AbortSignal,
): Promise<TrolleyImport> {
  const value = batch(
    await send(() =>
      apiClient.get(
        `trolleys/imports/${encodeURIComponent(id)}`,
        options(signal),
      ),
    ),
  );
  if (value.id !== id) throw invalid();
  return value;
}
export async function confirmImport(
  id: string,
  revision: number,
  signal?: AbortSignal,
): Promise<TrolleyImport> {
  const value = batch(
    await send(() =>
      apiClient.post(
        `trolleys/imports/${encodeURIComponent(id)}/confirm`,
        { revision },
        options(signal),
      ),
    ),
  );
  if (value.id !== id) throw invalid();
  return value;
}
export async function getImportRows(
  id: string,
  page: number,
  filter: string,
  signal?: AbortSignal,
  errorCode?: string,
): Promise<ImportRows> {
  const value = await send(() =>
    apiClient.get(`trolleys/imports/${encodeURIComponent(id)}/rows`, {
      ...options(signal),
      params: { page, size: 25, filter, ...(errorCode ? { errorCode } : {}) },
    }),
  );
  if (
    !isObject(value) ||
    !Array.isArray(value.items) ||
    !count(value.totalElements) ||
    value.page !== page ||
    value.size !== 25 ||
    !value.items.every(
      (row) =>
        isObject(row) &&
        count(row.rowNumber) &&
        ['code', 'tagName', 'uid'].every(
          (key) => typeof row[key] === 'string',
        ) &&
        Array.isArray(row.issues) &&
        row.issues.every(
          (issue) =>
            isObject(issue) &&
            ['field', 'code', 'message', 'correction'].every(
              (key) => typeof issue[key] === 'string',
            ),
        ),
    )
  )
    throw invalid();
  return value as unknown as ImportRows;
}
async function download(path: string, signal?: AbortSignal): Promise<Blob> {
  const value = await send(() =>
    apiClient.get(path, {
      ...options(signal),
      timeout: 0,
      responseType: 'blob',
    }),
  );
  if (!(value instanceof Blob) || !value.size || value.type.includes('json'))
    throw invalid();
  return value;
}
export function downloadImportTemplate(signal?: AbortSignal) {
  return download('trolleys/imports/template', signal);
}
export function downloadImportReport(id: string, signal?: AbortSignal) {
  return download(`trolleys/imports/${encodeURIComponent(id)}/report`, signal);
}
export async function getTrolleySummary(
  signal?: AbortSignal,
): Promise<TrolleySummary> {
  const value = await send(() =>
    apiClient.get('trolleys/summary', options(signal)),
  );
  if (
    !isObject(value) ||
    ![
      'total',
      'available',
      'occupied',
      'inactive',
      'tagged',
      'pendingUid',
    ].every((key) => count(value[key]))
  )
    throw invalid();
  const summary = value as unknown as TrolleySummary;
  if (
    summary.total !== summary.available + summary.occupied + summary.inactive ||
    summary.total !== summary.tagged + summary.pendingUid
  )
    throw invalid();
  return summary;
}
