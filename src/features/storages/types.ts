// Standalone StorageUnitController contract.
export interface StorageUnitRecord {
  id: string;
  code: string;
  name: string;
  active: boolean;
  version: number;
}
// Shared projection for list, detail, create, update and status.
export interface StorageUnitResponse extends StorageUnitRecord {
  tag_id: string | null;
  nfc_uid: string | null;
  tag_name: string | null;
  occupied: boolean;
}
export interface StorageUnitRequest {
  code: string;
  name: string;
  tagId: string;
}
export type UpdateStorageUnitRequest = StorageUnitRequest;
export interface StorageUnitStatusRequest {
  active: boolean;
}
export interface StorageTagOptionResponse {
  id: string;
  name: string;
  uid: string;
  status: 'ACTIVE' | 'DELETED';
  assigned: boolean;
}
export interface StorageFailure {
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
    Record<'code' | 'name' | 'nfcUids' | 'tagId' | 'nfcUid', string>
  >;
}
