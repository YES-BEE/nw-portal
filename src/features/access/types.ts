export type PadWorkflow = 'PROCESS_EXECUTION' | 'PREPARATION_DISPATCH';
import type { ApiPage } from '../../api/collections';
export interface AccessRoleResponse {
  code: string;
  name: string;
  description: string | null;
  built_in: boolean;
  active: boolean;
  pc_access: boolean;
  pad_access: boolean;
  pad_workflow?: PadWorkflow | null;
  permissions: string[];
  modules: string[];
}

export interface DeleteAccessRoleResponse {
  code: string;
  active: false;
}

export interface AccessRoleOptionResponse {
  code: string;
  name: string;
  pad_access?: boolean;
  pad_workflow?: PadWorkflow | null;
}

export type AccessRoleOptionsResponse = ApiPage<AccessRoleOptionResponse>;

export interface ModuleResponse {
  key: string;
  name: string;
  built_in: boolean;
  active: boolean;
  description?: string;
}

export type ModulesResponse = ApiPage<ModuleResponse>;

// ProcessAssignmentService.View in the backend.
export interface UserProcessAssignment {
  processId: string;
  processName: string;
  stationId: string;
  stationNumber: string;
  activeOnShift: boolean;
  processActive: boolean;
  stationActive: boolean;
}

export interface UserStationAssignment {
  stationId: string;
  stationNumber: string;
  stationName: string;
  stationActive: boolean;
  stationZero: boolean;
  allProcesses: boolean;
  processIds: string[];
}
export interface UserStationAssignmentRequest {
  stationId: string;
  allProcesses: boolean;
  processIds: string[];
}
export interface UserHistoryEvent {
  id: string;
  event_type: string;
  created_at: string;
  actor_name: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown>;
}
export interface UserResponse {
  id: string;
  username: string;
  display_name: string;
  enabled: boolean;
  must_change_password: boolean;
  created_at: string;
  status: UserStatus;
  initial_password_expires_at: string | null;
  role: string | null;
  processAssignments: UserProcessAssignment[];
  stationAssignments?: UserStationAssignment[];
}

export interface UserProcessAssignmentRequest {
  processId: string;
  activeOnShift: boolean;
}
export type UserStatus = 'ACTIVE' | 'INACTIVE';

export interface CreateUserRequest {
  username: string;
  displayName: string;
  initialPassword: string;
  role: string;
  processAssignments: UserProcessAssignmentRequest[];
  stationAssignments?: UserStationAssignmentRequest[];
  status?: UserStatus | null;
}
export type CreateUserField = keyof CreateUserRequest;
export type UpdateUserRequest = Omit<CreateUserRequest, 'initialPassword'>;
export interface ResetUserPasswordRequest {
  temporaryPassword: string;
}
export type UserField = CreateUserField | keyof ResetUserPasswordRequest;
export type UsersOperation =
  'list' | 'detail' | 'create' | 'update' | 'delete' | 'resetPassword';

export interface UsersFailure {
  kind:
    | 'authentication'
    | 'access'
    | 'roleChanged'
    | 'representation'
    | 'service'
    | 'network'
    | 'http'
    | 'invalidResponse'
    | 'notFound'
    | 'invalidRequest'
    | 'validation'
    | 'conflict';
  status?: number;
  code?: string;
  message?: string;
  fieldErrors?: Partial<Record<UserField, string>>;
  action: 'signIn' | 'retry' | 'reload' | 'none';
}

export interface SaveAccessRoleRequest {
  modules: string[];
  pcAccess: boolean;
  padAccess: boolean;
  padWorkflow?: PadWorkflow | null;
}

export interface CreateAccessRoleRequest extends SaveAccessRoleRequest {
  name: string;
}

export interface AccessRoleDraft extends Omit<
  SaveAccessRoleRequest,
  'pcAccess'
> {
  code: string;
  name: string;
}

export type AccessRoleField = keyof CreateAccessRoleRequest;
export type AccessRolesOperation = 'list' | 'create' | 'update' | 'delete';

// Only application-defined 403 responses have a guaranteed JSON contract.
export interface AccessRolesDeniedResponse {
  type: string;
  title: string;
  status: 403;
  detail: string;
  instance?: string;
  code: 'ACCESS_DENIED';
}

export interface AccessRolesFailure {
  kind:
    | 'authentication'
    | 'access'
    | 'roleChanged'
    | 'representation'
    | 'service'
    | 'network'
    | 'http'
    | 'invalidResponse'
    | 'validation'
    | 'invalidRequest'
    | 'notFound'
    | 'conflict';
  status?: number;
  code?: string;
  message?: string;
  fieldErrors?: Partial<Record<AccessRoleField, string>>;
  action: 'signIn' | 'retry' | 'reload' | 'none';
}
