import { beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import {
  checkImportFile,
  uploadImport,
  getImport,
  downloadImportReport,
} from './trolleyImportApi';

beforeEach(() => vi.restoreAllMocks());
it('given an Excel file at 500 MB accepts its size but refuses larger files and other extensions', () => {
  expect(checkImportFile({ name: 'fleet.xlsx', size: 500_000_000 })).toBeNull();
  expect(checkImportFile({ name: 'fleet.xlsx', size: 500_000_001 })).toContain(
    '500 MB',
  );
  for (const name of ['fleet.csv', 'fleet.xls', 'fleet.xlsx.exe']) {
    expect(checkImportFile({ name, size: 1 })).toContain('.xlsx');
  }
});
it('given a valid workbook uploads the file without loading it into a JavaScript array', async () => {
  const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
    status: 202,
    data: {
      id: 'import-1',
      filename: 'fleet.xlsx',
      mode: 'CREATE',
      state: 'PROCESSING',
      revision: 0,
      totalRows: 0,
      errorRows: 0,
      readyRows: 0,
      processedRows: 0,
    },
  });
  const file = new File(['xlsx'], 'fleet.xlsx');
  expect((await uploadImport(file, 'CREATE')).id).toBe('import-1');
  expect(post).toHaveBeenCalledWith(
    'trolleys/imports',
    expect.any(FormData),
    expect.objectContaining({
      timeout: 0,
      params: { mode: 'CREATE' },
      headers: { 'Content-Type': undefined },
    }),
  );
  expect((post.mock.calls[0][1] as FormData).get('file')).toBe(file);
});
it('given access or malformed response shows a useful error instead of a ready preview', async () => {
  const get = vi
    .spyOn(apiClient, 'get')
    .mockResolvedValue({ status: 403, data: { detail: 'Missing tag access' } });
  await expect(getImport('import-1')).rejects.toThrow('Missing tag access');
  get.mockResolvedValue({ status: 200, data: {} });
  await expect(getImport('import-1')).rejects.toThrow('unexpected');
});
it('given a binary error response does not download it as an Excel report', async () => {
  const blob = new Blob(['{"detail":"Preview expired"}'], {
    type: 'application/problem+json',
  });
  Object.defineProperty(blob, 'text', {
    value: async () => '{"detail":"Preview expired"}',
  });
  vi.spyOn(apiClient, 'get').mockResolvedValue({ status: 409, data: blob });
  await expect(downloadImportReport('import-1')).rejects.toThrow(
    'Preview expired',
  );
});
