import { readProblemDetails, safeApiText } from '../../api/problemDetails';
import type { UserField, UsersFailure, UsersOperation } from './types';

export class UsersError extends Error {
  readonly failure: UsersFailure;
  constructor(failure: UsersFailure) {
    super(failure.message);
    this.name = 'UsersError';
    this.failure = failure;
  }
}

export function parseUsersFailure(
  body: unknown,
  status: number,
  operation: UsersOperation = 'list',
): UsersFailure {
  const { problem, message } = readProblemDetails(body);
  const fields = problem?.fieldErrors;
  const validation =
    (operation === 'create' ||
      operation === 'update' ||
      operation === 'resetPassword') &&
    status === 400 &&
    problem?.code === 'VALIDATION_FAILED' &&
    fields &&
    typeof fields === 'object' &&
    !Array.isArray(fields);
  const fieldErrors: Partial<Record<UserField, string>> = {};
  if (validation)
    for (const field of [
      'username',
      'displayName',
      'initialPassword',
      'temporaryPassword',
      'role',
      'processAssignments',
      'stationAssignments',
      'status',
    ] as const) {
      const text = safeApiText((fields as Record<string, unknown>)[field]);
      if (text) fieldErrors[field] = text;
    }
  if (validation && !fieldErrors.processAssignments) {
    const messages = Object.entries(fields as Record<string, unknown>)
      .filter(([field]) => /^processAssignments\[\d+\](\.|$)/.test(field))
      .map(([, value]) => safeApiText(value))
      .filter((value): value is string => !!value);
    if (messages.length)
      fieldErrors.processAssignments = [...new Set(messages)].join(' ');
  }
  const roleChanged =
    status === 403 &&
    problem?.status === 403 &&
    problem.code === 'ACCESS_DENIED' &&
    typeof problem.type === 'string' &&
    typeof problem.title === 'string' &&
    problem.detail === 'Role changed; log in again' &&
    (problem.instance === undefined || typeof problem.instance === 'string');
  const kind: UsersFailure['kind'] =
    (operation === 'create' ||
      operation === 'update' ||
      operation === 'resetPassword') &&
    status === 400
      ? validation
        ? 'validation'
        : 'invalidRequest'
      : operation === 'create' && status === 404
        ? 'invalidRequest'
        : (operation === 'create' ||
              operation === 'update' ||
              operation === 'resetPassword' ||
              operation === 'delete') &&
            status === 409
          ? 'conflict'
          : (operation === 'detail' ||
                operation === 'update' ||
                operation === 'resetPassword' ||
                operation === 'delete') &&
              status === 404
            ? 'notFound'
            : (operation === 'detail' ||
                  operation === 'update' ||
                  operation === 'resetPassword' ||
                  operation === 'delete') &&
                status === 400
              ? 'invalidRequest'
              : status === 401
                ? 'authentication'
                : status === 403
                  ? roleChanged
                    ? 'roleChanged'
                    : 'access'
                  : status === 406
                    ? 'representation'
                    : status >= 500 && status <= 599
                      ? 'service'
                      : 'http';
  return {
    kind,
    status,
    message,
    code: safeApiText(problem?.code),
    ...(Object.keys(fieldErrors).length ? { fieldErrors } : {}),
    action:
      kind === 'authentication' || kind === 'roleChanged'
        ? 'signIn'
        : (operation === 'create' ||
              operation === 'update' ||
              operation === 'resetPassword') &&
            (kind === 'validation' ||
              kind === 'invalidRequest' ||
              kind === 'conflict')
          ? 'none'
          : kind === 'notFound' ||
              kind === 'invalidRequest' ||
              (operation === 'delete' && kind === 'conflict')
            ? 'reload'
            : kind === 'access' || kind === 'representation'
              ? 'none'
              : 'retry',
  };
}
