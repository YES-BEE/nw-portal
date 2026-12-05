import type {
  StorageUnitResponse,
  StorageTagOptionResponse,
} from '../features/storages/types';
export const storageUnitResponse: StorageUnitResponse = {
  id: 'unit-1',
  code: 'ST-001',
  name: 'Holding Unit',
  active: true,
  version: 0,
  tag_id: 'current-tag',
  nfc_uid: 'PRIVATE-STORAGE-UID',
  tag_name: 'Holding Unit Tag',
  occupied: false,
};
export const storageTags: StorageTagOptionResponse[] = [
  {
    id: 'current-tag',
    name: 'Holding Unit Tag',
    uid: 'PRIVATE-STORAGE-UID',
    status: 'ACTIVE',
    assigned: true,
  },
  {
    id: 'free-tag',
    name: 'Available Storage Tag',
    uid: 'PRIVATE-FREE-UID',
    status: 'ACTIVE',
    assigned: false,
  },
  {
    id: 'other-tag',
    name: 'Other Asset Tag',
    uid: 'PRIVATE-OTHER-UID',
    status: 'ACTIVE',
    assigned: true,
  },
];
