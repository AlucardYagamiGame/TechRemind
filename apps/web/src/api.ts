import type {
  MeResponse,
  RequestCodeResponse,
  UserResponse,
} from '../../api/src/auth/router.ts';
import type {
  AvatarResponse,
  AvatarSignResponse,
} from '../../api/src/auth/avatar-router.ts';
import type { AvatarUploadParams } from '../../api/src/auth/cloudinary.ts';
import type {
  CheckCodeInput,
  CompleteRegistrationInput,
  RequestCodeInput,
  LoginInput,
} from '../../api/src/auth/schemas.ts';
import type { AdminStats } from '../../api/src/admin/service.ts';
import type { SaveHistoryInput } from '../../api/src/history/schemas.ts';
import type { HistoryList } from '../../api/src/history/service.ts';
import type { ErrorBody, ErrorFields } from '../../api/src/http/errors.ts';
import type { SaveProgressInput } from '../../api/src/progress/schemas.ts';
import type { Activity } from '../../api/src/progress/service.ts';
import type { SessionsResponse } from '../../api/src/sessions/router.ts';
import type {
  CreateSessionRequest,
  ShortcutSessionInput,
} from '../../api/src/sessions/schemas.ts';
import type { Shortcuts } from '../../api/src/sessions/service.ts';
import type { ImportCleanResult } from '../../api/src/collections/import-cleaner.ts';
import type {
  ImportPreview,
  ImportResult,
} from '../../api/src/collections/import-service.ts';
import type { QuestionDto } from '../../api/src/collections/question-service.ts';
import type { QuestionBody } from '../../api/src/collections/schemas.ts';
import type {
  CollectionDto,
  CollectionSummaryDto,
} from '../../api/src/collections/service.ts';
import type { TopicsResponse } from '../../api/src/topics/router.ts';
import type { ClientErrorCode } from './i18n/errors.ts';
import type { TranslateResult } from '../../api/src/collections/translation-service.ts';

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
const avatarUploadTimeoutMs = 30_000;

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

export async function sendContactMessage(input: {
  topic: 'support' | 'feedback';
  message: string;
}): Promise<void> {
  await post('/api/contact', input);
}

export async function logout(): Promise<void> {
  await request('/api/auth/logout', { method: 'POST' });
}

export type CodeFlow = 'register' | 'reset';

const flowPath = (flow: CodeFlow) =>
  flow === 'reset' ? 'password-reset' : 'register';

export async function requestCode(
  input: RequestCodeInput,
  flow: CodeFlow = 'register',
): Promise<RequestCodeResponse> {
  return readJson(
    await post(`/api/auth/${flowPath(flow)}/request-code`, input),
  );
}

export async function checkCode(
  input: CheckCodeInput,
  flow: CodeFlow = 'register',
): Promise<void> {
  await post(`/api/auth/${flowPath(flow)}/check-code`, input);
}

export async function completeRegistration(
  input: CompleteRegistrationInput,
  flow: CodeFlow = 'register',
): Promise<UserResponse> {
  return readJson(await post(`/api/auth/${flowPath(flow)}/complete`, input));
}

export async function createSession(
  input: CreateSessionRequest,
): Promise<SessionsResponse> {
  return readJson(await post('/api/sessions', input));
}

export async function createShortcutSession(
  input: ShortcutSessionInput,
): Promise<SessionsResponse> {
  return readJson(await post('/api/sessions/shortcut', input));
}

export async function fetchShortcuts(signal?: AbortSignal): Promise<Shortcuts> {
  return readJson(await request('/api/sessions/shortcuts', { signal }));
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

export async function fetchActivity(signal?: AbortSignal): Promise<Activity> {
  return readJson(await request('/api/progress/activity', { signal }));
}

export async function fetchAdminStats(
  signal?: AbortSignal,
): Promise<AdminStats> {
  return readJson(await request('/api/admin/stats', { signal }));
}

export async function signAvatarUpload(): Promise<AvatarSignResponse> {
  return readJson(await post('/api/profile/avatar/sign', {}));
}

export async function uploadAvatarFile(
  file: File,
  upload: AvatarUploadParams,
): Promise<number> {
  const form = new FormData();
  form.set('file', file);
  form.set('api_key', upload.apiKey);
  form.set('timestamp', String(upload.timestamp));
  form.set('signature', upload.signature);
  form.set('public_id', upload.publicId);
  form.set('upload_preset', upload.uploadPreset);
  form.set('overwrite', upload.overwrite);
  form.set('invalidate', upload.invalidate);

  let response: Response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${upload.cloudName}/image/upload`,
      {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(avatarUploadTimeoutMs),
      },
    );
  } catch {
    throw new ApiError('network_error', 0);
  }
  if (!response.ok) throw new ApiError('avatar_unavailable', response.status);

  const body = (await response.json().catch(() => null)) as {
    version?: unknown;
  } | null;
  if (typeof body?.version !== 'number')
    throw new ApiError('unknown', response.status);
  return body.version;
}

export async function saveAvatar(version: number): Promise<AvatarResponse> {
  return readJson(await sendJson('PUT', '/api/profile/avatar', { version }));
}

export async function removeAvatar(): Promise<void> {
  await request('/api/profile/avatar', { method: 'DELETE' });
}

export async function fetchCollections(
  signal?: AbortSignal,
): Promise<{ collections: CollectionSummaryDto[] }> {
  return readJson(await request('/api/collections', { signal }));
}

export async function createCollection(
  title: string,
): Promise<{ collection: CollectionDto }> {
  return readJson(await post('/api/collections', { title }));
}

export async function renameCollection(
  id: string,
  title: string,
): Promise<{ collection: CollectionDto }> {
  return readJson(await sendJson('PUT', `/api/collections/${id}`, { title }));
}

export async function translateCollection(
  id: string,
): Promise<TranslateResult> {
  return readJson(await post(`/api/collections/${id}/translate`, {}));
}

export async function deleteCollection(id: string): Promise<void> {
  await request(`/api/collections/${id}`, { method: 'DELETE' });
}

export async function fetchCollection(
  id: string,
  signal?: AbortSignal,
): Promise<{ collection: CollectionDto }> {
  return readJson(await request(`/api/collections/${id}`, { signal }));
}

export async function fetchCollectionQuestions(
  id: string,
  signal?: AbortSignal,
): Promise<{ questions: QuestionDto[] }> {
  return readJson(
    await request(`/api/collections/${id}/questions`, { signal }),
  );
}

export async function createQuestion(
  collectionId: string,
  body: QuestionBody,
): Promise<{ question: QuestionDto }> {
  return readJson(
    await post(`/api/collections/${collectionId}/questions`, body),
  );
}

export async function updateQuestion(
  collectionId: string,
  questionId: string,
  body: QuestionBody,
): Promise<{ question: QuestionDto }> {
  return readJson(
    await sendJson(
      'PUT',
      `/api/collections/${collectionId}/questions/${questionId}`,
      body,
    ),
  );
}

export async function deleteQuestion(
  collectionId: string,
  questionId: string,
): Promise<void> {
  await request(`/api/collections/${collectionId}/questions/${questionId}`, {
    method: 'DELETE',
  });
}

export async function previewImport(
  collectionId: string,
  content: string,
): Promise<ImportPreview> {
  return readJson(
    await post(`/api/collections/${collectionId}/import/preview`, { content }),
  );
}

export async function cleanImport(
  collectionId: string,
  content: string,
): Promise<ImportCleanResult> {
  return readJson(
    await post(`/api/collections/${collectionId}/import/clean`, { content }),
  );
}

export async function confirmImport(
  collectionId: string,
  content: string,
  includeDuplicates = false,
): Promise<ImportResult> {
  return readJson(
    await post(`/api/collections/${collectionId}/import/confirm`, {
      content,
      includeDuplicates,
    }),
  );
}
