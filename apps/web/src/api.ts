import type {
  MeResponse,
  RequestCodeResponse,
  UserResponse,
} from '../../api/src/auth/router.ts';
import type {
  CheckCodeInput,
  CompleteRegistrationInput,
  RequestCodeInput,
  LoginInput,
  RegisterInput,
  ResendVerificationInput,
  VerifyEmailInput,
} from '../../api/src/auth/schemas.ts';
import type { AdminStats } from '../../api/src/admin/service.ts';
import type { SaveHistoryInput } from '../../api/src/history/schemas.ts';
import type { HistoryList } from '../../api/src/history/service.ts';
import type { ErrorBody, ErrorFields } from '../../api/src/http/errors.ts';
import type { SaveProgressInput } from '../../api/src/progress/schemas.ts';
import type { SessionsResponse } from '../../api/src/sessions/router.ts';
import type { CreateSessionInput } from '../../api/src/sessions/schemas.ts';
import type { TopicsResponse } from '../../api/src/topics/router.ts';
import type { ClientErrorCode } from './i18n/errors.ts';

export class ApiError extends Error {
  readonly code: ClientErrorCode;
  readonly status: number;
  readonly fields: ErrorFields | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(
    code: ClientErrorCode,
    status: number,
    details: { fields?: ErrorFields; retryAfterSeconds?: number } = {},
  ) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.fields = details.fields;
    this.retryAfterSeconds = details.retryAfterSeconds;
  }
}

const unreachableStatuses = [502, 503, 504];
const saveProgressTimeoutMs = 10_000;

async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response
    .json()
    .catch(() => null)) as Partial<ErrorBody> | null;
  const retryAfter = Number(response.headers.get('Retry-After'));
  const fallback = unreachableStatuses.includes(response.status)
    ? 'network_error'
    : 'unknown';

  return new ApiError(body?.error?.code ?? fallback, response.status, {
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

function sendJson(
  method: 'POST' | 'PUT',
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  return request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
}

function post(path: string, body: unknown): Promise<Response> {
  return sendJson('POST', path, body);
}

async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError('unknown', response.status);
  }
}

export async function fetchMe(signal?: AbortSignal): Promise<MeResponse> {
  return readJson(await request('/api/auth/me', { signal }));
}

export async function fetchTopics(
  signal?: AbortSignal,
): Promise<TopicsResponse> {
  return readJson(await request('/api/topics', { signal }));
}

export async function login(input: LoginInput): Promise<UserResponse> {
  return readJson(await post('/api/auth/login', input));
}

export async function logout(): Promise<void> {
  await request('/api/auth/logout', { method: 'POST' });
}

export async function register(input: RegisterInput): Promise<void> {
  await post('/api/auth/register', input);
}

export async function requestCode(
  input: RequestCodeInput,
): Promise<RequestCodeResponse> {
  return readJson(await post('/api/auth/register/request-code', input));
}

export async function checkCode(input: CheckCodeInput): Promise<void> {
  await post('/api/auth/register/check-code', input);
}

export async function completeRegistration(
  input: CompleteRegistrationInput,
): Promise<UserResponse> {
  return readJson(await post('/api/auth/register/complete', input));
}

export async function verifyEmail(
  token: VerifyEmailInput['token'],
): Promise<UserResponse> {
  return readJson(await post('/api/auth/verify-email', { token }));
}

export async function resendVerification(
  input: ResendVerificationInput,
): Promise<void> {
  await post('/api/auth/resend-verification', input);
}

export async function createSession(
  input: CreateSessionInput,
): Promise<SessionsResponse> {
  return readJson(await post('/api/sessions', input));
}

export async function saveProgress(
  questionId: string,
  status: SaveProgressInput['status'],
): Promise<void> {
  const timeout = AbortSignal.timeout(saveProgressTimeoutMs);
  await sendJson('PUT', `/api/progress/${questionId}`, { status }, timeout);
}

export async function saveHistory(input: SaveHistoryInput): Promise<void> {
  await post('/api/training-sessions', input);
}

export async function fetchHistory(signal?: AbortSignal): Promise<HistoryList> {
  return readJson(await request('/api/training-sessions', { signal }));
}

export async function deleteHistory(id?: string): Promise<void> {
  const path = id ? `/api/training-sessions/${id}` : '/api/training-sessions';
  await request(path, { method: 'DELETE' });
}

export async function fetchAdminStats(
  signal?: AbortSignal,
): Promise<AdminStats> {
  return readJson(await request('/api/admin/stats', { signal }));
}
