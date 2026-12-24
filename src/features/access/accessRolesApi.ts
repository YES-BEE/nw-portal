import { readApiPage } from '../../api/collections';
import type { ApiPage, ListQuery } from '../../api/collections';
import { collectApiItems } from '../../api/collections';
import { apiClient } from '../../api/client';
import axios from 'axios';
import type { AxiosResponse } from 'axios';
import {
  AccessRolesError,
  parseAccessRolesFailure,
} from './accessRolesFailure';
import type {
  AccessRoleResponse,
  DeleteAccessRoleResponse,
  ModuleResponse,
  UserHistoryEvent,
  ModulesResponse,
  AccessRoleOptionResponse,
  AccessRoleOptionsResponse,
  AccessRolesOperation,
  CreateAccessRoleRequest,
  SaveAccessRoleRequest,
} from './types';

function validWorkflow(value: unknown) {
  return (
    value === undefined ||
    value === null ||
    value === 'PROCESS_EXECUTION' ||
    value === 'PREPARATION_DISPATCH'
  );
}

function isRole(value: unknown): value is AccessRoleResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const role = value as Record<string, unknown>;
  return (
    validWorkflow(role.pad_workflow) &&
    typeof role.code === 'string' &&
    !!role.code.trim() &&
    typeof role.name === 'string' &&
    !!role.name.trim() &&
    (role.description === null || typeof role.description === 'string') &&
    ['built_in', 'active', 'pc_access', 'pad_access'].every(
      (key) => typeof role[key] === 'boolean',
    ) &&
    ['permissions', 'modules'].every(
      (key) =>
        Array.isArray(role[key]) &&
        role[key].every((entry: unknown) => typeof entry === 'string'),
    )
  );
}

async function request<T = unknown>(
  operation: () => Promise<AxiosResponse<T>>,
  kind: AccessRolesOperation = 'list',
): Promise<T> {
  let response;
  try {
    response = await operation();
  } catch (error: unknown) {
    if (axios.isCancel(error)) throw error;
    if (axios.isAxiosError(error) && error.response) {
      throw new AccessRolesError(
        parseAccessRolesFailure(
          error.response.data,
          error.response.status,
          kind,
        ),
      );
    }
    throw new AccessRolesError({ kind: 'network', action: 'retry' });
  }
  if (response.status < 200 || response.status >= 300) {
    throw new AccessRolesError(
      parseAccessRolesFailure(response.data, response.status, kind),
    );
  }
  return response.data;
}

export async function getAccessRoleOptions(
  signal?: AbortSignal,
): Promise<AccessRoleOptionResponse[]> {
  const isOption = (value: unknown): value is AccessRoleOptionResponse => {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return false;
    const option = value as Record<string, unknown>;
    return (
      validWorkflow(option.pad_workflow) &&
      (option.pad_access === undefined ||
        typeof option.pad_access === 'boolean') &&
      typeof option.code === 'string' &&
      !!option.code.trim() &&
      typeof option.name === 'string' &&
      !!option.name.trim()
    );
  };
  return collectApiItems(
    (params) =>
      request(() =>
        apiClient.get<AccessRoleOptionsResponse>('access-roles/options', {
          ...(params ? { params } : {}),
          signal,
          timeout: 10000,
          validateStatus: () => true,
        }),
      ),
    isOption,
    (item) => item.code,
    () => {
      throw new AccessRolesError({ kind: 'invalidResponse', action: 'retry' });
    },
  );
}
export async function getModules(
  signal?: AbortSignal,
): Promise<ModuleResponse[]> {
  const isModule = (value: unknown): value is ModuleResponse => {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return false;
    const module = value as Record<string, unknown>;
    return (
      typeof module.key === 'string' &&
      !!module.key.trim() &&
      typeof module.name === 'string' &&
      !!module.name.trim() &&
      typeof module.built_in === 'boolean' &&
      typeof module.active === 'boolean' &&
      (module.description === undefined ||
        typeof module.description === 'string')
    );
  };
  return collectApiItems(
    (params) =>
      request(() =>
        apiClient.get<ModulesResponse>('modules', {
          ...(params ? { params } : {}),
          signal,
          timeout: 10000,
          validateStatus: () => true,
        }),
      ),
    isModule,
    (item) => item.key,
    () => {
      throw new AccessRolesError({ kind: 'invalidResponse', action: 'retry' });
    },
  );
}
export async function saveAccessRole(
  roleCode: string,
  body: SaveAccessRoleRequest,
  signal?: AbortSignal,
): Promise<ApiPage<AccessRoleResponse>> {
  const data = await request(
    () =>
      apiClient.put<ApiPage<AccessRoleResponse>>(
        `access-roles/${encodeURIComponent(roleCode)}`,
        {
          modules: body.modules,
          pcAccess: body.pcAccess,
          padAccess: body.padAccess,
          ...(body.padWorkflow !== undefined
            ? { padWorkflow: body.padWorkflow }
            : {}),
        },
        { signal, timeout: 10000, validateStatus: () => true },
      ),
    'update',
  );
  return readApiPage(
    data,
    { page: 0, size: 20, search: '' },
    isRole,
    (role) => role.code,
    () => {
      throw new AccessRolesError({ kind: 'invalidResponse', action: 'retry' });
    },
  );
}

export async function deleteAccessRole(
  roleCode: string,
  signal?: AbortSignal,
): Promise<DeleteAccessRoleResponse> {
  const data = await request(
    () =>
      apiClient.delete<DeleteAccessRoleResponse>(
        `access-roles/${encodeURIComponent(roleCode)}`,
        { signal, timeout: 10000, validateStatus: () => true },
      ),
    'delete',
  );
  if (!data || data.code !== roleCode || data.active !== false)
    throw new AccessRolesError({ kind: 'invalidResponse', action: 'retry' });
  return data;
}

export async function createAccessRole(
  body: CreateAccessRoleRequest,
  signal?: AbortSignal,
): Promise<AccessRoleResponse> {
  const data = await request(
    () =>
      apiClient.post<AccessRoleResponse>(
        'access-roles',
        {
          name: body.name,
          modules: body.modules,
          pcAccess: body.pcAccess,
          padAccess: body.padAccess,
          ...(body.padWorkflow !== undefined
            ? { padWorkflow: body.padWorkflow }
            : {}),
        },
        { signal, timeout: 10000, validateStatus: () => true },
      ),
    'create',
  );
  if (!isRole(data))
    throw new AccessRolesError({ kind: 'invalidResponse', action: 'retry' });
  return data;
}

export async function getAccessRolesPage(
  query: ListQuery & { includeInactive?: boolean },
  signal?: AbortSignal,
): Promise<ApiPage<AccessRoleResponse>> {
  const data = await request(() =>
    apiClient.get<unknown>('access-roles', {
      params: query,
      signal,
      timeout: 10000,
      validateStatus: () => true,
    }),
  );
  return readApiPage(
    data,
    query,
    isRole,
    (item) => item.code,
    () => {
      throw new AccessRolesError({ kind: 'invalidResponse', action: 'retry' });
    },
  );
}

export async function getRoleHistory(
  code: string,
  query: ListQuery,
  signal?: AbortSignal,
): Promise<ApiPage<UserHistoryEvent>> {
  const data = await request(() =>
    apiClient.get<unknown>(`access-roles/${encodeURIComponent(code)}/history`, {
      params: query,
      signal,
      timeout: 10000,
      validateStatus: () => true,
    }),
  );
  return readApiPage(
    data,
    query,
    (value): value is UserHistoryEvent => {
      if (!value || typeof value !== 'object' || Array.isArray(value))
        return false;
      const row = value as Record<string, unknown>;
      return (
        ['id', 'event_type', 'actor_name'].every(
          (key) => typeof row[key] === 'string',
        ) &&
        typeof row.created_at === 'string' &&
        Number.isFinite(Date.parse(row.created_at)) &&
        (row.before === null ||
          (!!row.before &&
            typeof row.before === 'object' &&
            !Array.isArray(row.before))) &&
        !!row.after &&
        typeof row.after === 'object' &&
        !Array.isArray(row.after)
      );
    },
    (row) => row.id,
    () => {
      throw new AccessRolesError({ kind: 'invalidResponse', action: 'retry' });
    },
  );
}
