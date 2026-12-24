import axios from 'axios';
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { readProblemDetails } from './problemDetails';

type AuthRequestConfig = InternalAxiosRequestConfig & {
  authRetried?: boolean;
  authSessionVersion?: number;
};
let accessToken: (
  allowRefresh: boolean,
) => string | null | Promise<string | null> = () => null;
let refreshToken: (
  authorization: string,
  version: number,
) => Promise<string | null> = async () => null;
let sessionVersion: () => number = () => 0;
let sessionInvalidated: (reason: string) => void = () => {};
export function setSessionInvalidatedHandler(
  handler: typeof sessionInvalidated,
) {
  sessionInvalidated = handler;
}

export function setAccessTokenProvider(
  provider: typeof accessToken,
  refresh: typeof refreshToken,
  version: typeof sessionVersion,
) {
  accessToken = provider;
  refreshToken = refresh;
  sessionVersion = version;
}

function getApiBaseUrl() {
  const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
  const baseUrl = configuredBaseUrl || window.location.origin;
  const version = import.meta.env.VITE_API_VERSION?.trim() ?? '';
  return new URL(`/api/${version}/`, baseUrl).toString();
}

export const apiClient = axios.create({
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json, application/problem+json',
  },
});

function requestPolicy(config: InternalAxiosRequestConfig) {
  const api = new URL(getApiBaseUrl());
  const target = new URL(apiClient.getUri(config));
  const backend =
    target.origin === api.origin && target.pathname.startsWith(api.pathname);
  const path = target.pathname.replace(/\/+$/, '');
  const anonymous =
    path === `${api.pathname}auth/login` ||
    path === `${api.pathname}auth/refresh` ||
    (config.method?.toLowerCase() === 'get' &&
      target.pathname === `${api.pathname}auth/credential-policy`);
  const logout = path === `${api.pathname}auth/logout`;
  const passwordChange = path === `${api.pathname}auth/change-password`;
  return { backend, anonymous, logout, passwordChange };
}

apiClient.interceptors.request.use(async (config: AuthRequestConfig) => {
  config.baseURL ??= getApiBaseUrl();
  const policy = requestPolicy(config);
  const version = sessionVersion();
  const token =
    policy.backend && !policy.anonymous
      ? await accessToken(!policy.logout)
      : null;
  if (version !== sessionVersion()) throw new axios.CanceledError();
  config.authSessionVersion = version;
  config.headers.set('Authorization', token ? `Bearer ${token}` : null);
  return config;
});

async function retryUnauthorized(
  response: AxiosResponse,
): Promise<AxiosResponse | null> {
  const config = response.config as AuthRequestConfig;
  const policy = requestPolicy(config);
  if (
    policy.backend &&
    response.status === 401 &&
    ['ACCOUNT_DEACTIVATED', 'ACCESS_CHANGED'].includes(
      String(readProblemDetails(response.data).problem?.code),
    )
  ) {
    if (config.authSessionVersion === sessionVersion())
      sessionInvalidated(
        String(readProblemDetails(response.data).problem?.code),
      );
    return null;
  }
  const wrongCurrentPassword =
    policy.passwordChange &&
    readProblemDetails(response.data).problem?.code === 'AUTHENTICATION_FAILED';
  if (
    response.status !== 401 ||
    !policy.backend ||
    policy.anonymous ||
    policy.logout ||
    wrongCurrentPassword ||
    config.authRetried
  )
    return null;
  const authorization = config.headers.get('Authorization');
  if (typeof authorization !== 'string') return null;
  const token = await refreshToken(
    authorization,
    config.authSessionVersion ?? -1,
  );
  if (!token) return null;
  config.authRetried = true;
  return apiClient.request(config);
}

apiClient.interceptors.response.use(
  async (response) => (await retryUnauthorized(response)) ?? response,
  async (error: unknown) => {
    if (axios.isAxiosError(error) && error.response) {
      const retried = await retryUnauthorized(error.response);
      if (retried) return retried;
    }
    return Promise.reject(error);
  },
);
