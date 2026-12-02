// Functions that call the backend live here. Add new API calls next to this one.
import type { MeResponse, UserResponse } from '../../api/src/auth/router.ts';
import type { LoginInput, RegisterInput, ResendVerificationInput } from '../../api/src/auth/schemas.ts';
import type { ErrorBody, ErrorFields } from '../../api/src/http/errors.ts';
import type { ClientErrorCode } from './i18n/errors.ts';

export interface VersionInfo {
  name: string;
  version: string;
}

export async function fetchVersion(signal?: AbortSignal): Promise<VersionInfo> {
  // A relative URL: in development Vite forwards /api/* to the Express server.
  const response = await fetch('/api/version', { signal });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return (await response.json()) as VersionInfo;
}

// What the functions below throw. The UI shows its own text for `code`.
export class ApiError extends Error {
  readonly code: ClientErrorCode;
  // 0 when the request did not reach the server.
  readonly status: number;
  readonly fields: ErrorFields | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(code: ClientErrorCode, status: number, details: { fields?: ErrorFields; retryAfterSeconds?: number } = {}) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.fields = details.fields;
    this.retryAfterSeconds = details.retryAfterSeconds;
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  // The body is not JSON when something between the browser and the API answers (for example a proxy).
  const body = (await response.json().catch(() => null)) as Partial<ErrorBody> | null;
  const retryAfter = Number(response.headers.get('Retry-After'));

  return new ApiError(body?.error?.code ?? 'unknown', response.status, {
    fields: body?.error?.fields,
    retryAfterSeconds: retryAfter > 0 ? retryAfter : undefined,
  });
}

async function request(path: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError('network_error', 0);
  }

  if (!response.ok) throw await toApiError(response);
  return response;
}

function post(path: string, body: unknown): Promise<Response> {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError('unknown', response.status);
  }
}

// Who is logged in. A Guest gets { user: null }.
export async function fetchMe(signal?: AbortSignal): Promise<MeResponse> {
  return readJson(await request('/api/auth/me', { signal }));
}

// The server answers with the User and sets the session cookie.
export async function login(input: LoginInput): Promise<UserResponse> {
  return readJson(await post('/api/auth/login', input));
}

// Creates an Unverified account and sends the email with the Verification link. Nobody is logged in.
export async function register(input: RegisterInput): Promise<void> {
  await post('/api/auth/register', input);
}

// 204 with no body, whatever the state of the email.
export async function resendVerification(input: ResendVerificationInput): Promise<void> {
  await post('/api/auth/resend-verification', input);
}
