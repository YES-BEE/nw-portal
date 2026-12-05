import { apiPage } from '../../test/apiPage';
import { beforeEach, expect, it, vi } from 'vitest';
import { CanceledError } from 'axios';
import { apiClient } from '../../api/client';
import { storageUnitResponse as unit, storageTags } from '../../test/storages';
import {
  createStorageUnit,
  updateStorageUnit,
  getStorageUnit,
  getStorageUnits,
  getStorageTags,
  parseStorageFailure,
  setStorageUnitStatus,
} from './storagesApi';
const query = { page: 0, size: 10, search: 'holding' };
beforeEach(() => vi.restoreAllMocks());
it('lists standalone units without requiring Station or Area fields', async () => {
  const get = vi
    .spyOn(apiClient, 'get')
    .mockResolvedValue({ status: 200, data: apiPage([unit], query) });
  expect((await getStorageUnits(query)).items).toEqual([unit]);
  expect(get).toHaveBeenCalledWith(
    'storage-units',
    expect.objectContaining({ params: query }),
  );
});
it.each([
  { ...unit, occupied: undefined },
  { ...unit, name: '' },
  { ...unit, version: -1 },
])('rejects malformed unit responses', async (value) => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({ status: 200, data: value });
  await expect(getStorageUnit(unit.id)).rejects.toMatchObject({
    failure: { kind: 'invalidResponse' },
  });
});
it('creates and updates units with one tag and no parent fields', async () => {
  const body = { code: unit.code, name: unit.name, tagId: 'free-tag' };
  const post = vi
    .spyOn(apiClient, 'post')
    .mockResolvedValue({ status: 200, data: unit });
  const put = vi
    .spyOn(apiClient, 'put')
    .mockResolvedValue({ status: 200, data: unit });
  expect(await createStorageUnit(body)).toEqual(unit);
  expect(await updateStorageUnit(unit.id, body)).toEqual(unit);
  expect(post).toHaveBeenCalledWith('storage-units', body, expect.anything());
  expect(put).toHaveBeenCalledWith(
    'storage-units/unit-1',
    body,
    expect.anything(),
  );
});
it('validates activation responses', async () => {
  const patch = vi
    .spyOn(apiClient, 'patch')
    .mockResolvedValue({ status: 200, data: { ...unit, active: false } });
  await expect(
    setStorageUnitStatus(unit.id, { active: true }),
  ).rejects.toMatchObject({ failure: { kind: 'invalidResponse' } });
  patch.mockResolvedValue({ status: 200, data: unit });
  expect((await setStorageUnitStatus(unit.id, { active: true })).active).toBe(
    true,
  );
});
it('collects registered tags through lookups without requiring tag-management access', async () => {
  const get = vi
    .spyOn(apiClient, 'get')
    .mockResolvedValueOnce({
      status: 200,
      data: {
        tags: { items: [storageTags[0]], page: 0, size: 1, totalElements: 2 },
      },
    })
    .mockResolvedValueOnce({
      status: 200,
      data: {
        tags: { items: [storageTags[1]], page: 1, size: 1, totalElements: 2 },
      },
    });
  expect(await getStorageTags()).toEqual(storageTags.slice(0, 2));
  expect(get).toHaveBeenLastCalledWith(
    'ui/lookups',
    expect.objectContaining({ params: { page: 1, size: 1 } }),
  );
});
it.each([
  [400, 'VALIDATION_FAILED', 'validation', 'none'],
  [400, 'INVALID_ARGUMENT', 'invalidRequest', 'none'],
  [401, 'AUTHENTICATION_FAILED', 'authentication', 'signIn'],
  [403, 'ACCESS_DENIED', 'access', 'none'],
  [404, 'NOT_FOUND', 'notFound', 'reload'],
  [409, 'NOT_FOUND', 'notFound', 'reload'],
  [409, 'NFC_ALREADY_ASSIGNED', 'conflict', 'none'],
  [409, 'NFC_DISABLED', 'conflict', 'none'],
  [409, 'DATA_CONFLICT', 'conflict', 'none'],
  [503, undefined, 'service', 'retry'],
])('handles backend status %s and %s', async (status, code, kind, action) => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    status,
    data: { code, detail: 'Backend explanation' },
  });
  await expect(getStorageUnit(unit.id)).rejects.toMatchObject({
    failure: { kind, action, message: 'Backend explanation' },
  });
});
it('maps unit and indexed NFC validation errors without guessing generic constraint conflicts', () => {
  expect(
    parseStorageFailure(
      {
        code: 'VALIDATION_FAILED',
        fieldErrors: {
          code: 'Required code',
          name: 'Required name',
          'nfcUids[0]': 'Invalid tag',
          hidden: 'ignored',
        },
      },
      400,
    ).fieldErrors,
  ).toEqual({
    code: 'Required code',
    name: 'Required name',
    nfcUids: 'Invalid tag',
  });
  expect(
    parseStorageFailure(
      {
        code: 'NFC_ALREADY_ASSIGNED',
        detail: 'Unassign the NFC tag before assigning it to another asset',
      },
      409,
    ).fieldErrors,
  ).toEqual({
    nfcUids: 'Unassign the NFC tag before assigning it to another asset',
  });
  expect(
    parseStorageFailure(
      {
        code: 'DATA_CONFLICT',
        detail:
          'The operation violates a uniqueness, reference, or state constraint',
      },
      409,
    ).fieldErrors,
  ).toEqual({});
  expect(
    parseStorageFailure(
      { code: 'ACCESS_DENIED', detail: 'Role changed; log in again' },
      403,
    ),
  ).toMatchObject({ kind: 'roleChanged', action: 'signIn' });
});
it('preserves cancellation and reports transport failures', async () => {
  const get = vi
    .spyOn(apiClient, 'get')
    .mockRejectedValue(new Error('Offline'));
  await expect(getStorageUnit(unit.id)).rejects.toMatchObject({
    failure: { kind: 'network', action: 'retry' },
  });
  const cancelled = new CanceledError();
  get.mockRejectedValue(cancelled);
  await expect(getStorageUnit(unit.id)).rejects.toBe(cancelled);
});
