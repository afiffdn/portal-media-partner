/**
 * Centralized API Service Layer.
 * Uses VITE_API_BASE_URL (default: /api/v1) so frontend UI components remain decoupled
 * from server addresses and ready for external LARAVEL_API_BASE_URL proxy deployment.
 *
 * Security: Session/JWT tokens are kept strictly in JS memory — NEVER stored in localStorage or sessionStorage.
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');

let inMemorySessionToken: string | null = null;
let inMemoryJwtToken: string | null = null;

export function setInMemoryAuthTokens(tokens: {
  sessionToken?: string | null;
  jwtToken?: string | null;
}) {
  if (tokens.sessionToken !== undefined) inMemorySessionToken = tokens.sessionToken;
  if (tokens.jwtToken !== undefined) inMemoryJwtToken = tokens.jwtToken;
}

export function clearInMemoryAuthTokens() {
  inMemorySessionToken = null;
  inMemoryJwtToken = null;
}

export function hasInMemoryJwt(): boolean {
  return Boolean(inMemoryJwtToken);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function buildHeaders(extra?: Record<string, string>): HeadersInit {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...extra,
  };
  if (inMemoryJwtToken) {
    headers['X-Better-Auth-JWT'] = inMemoryJwtToken;
  }
  if (inMemorySessionToken) {
    headers['Authorization'] = `Bearer ${inMemorySessionToken}`;
  }
  return headers;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    isFormData?: boolean;
  } = {}
): Promise<T> {
  const url = path.startsWith('/api/') ? path : `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const method = options.method || 'GET';
  const headers = buildHeaders(
    options.isFormData || options.body === undefined
      ? undefined
      : { 'Content-Type': 'application/json' }
  );

  const response = await fetch(url, {
    method,
    credentials: 'include',
    headers,
    body: options.isFormData
      ? (options.body as FormData)
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const msg =
      (data && (data.error || data.message)) ||
      `Permintaan gagal dengan status HTTP ${response.status}.`;
    throw new ApiError(msg, response.status);
  }

  return data as T;
}

export async function downloadPrivateFile(fileId: number, filename: string): Promise<void> {
  const response = await fetch(`${API_BASE}/files/${fileId}/download`, {
    method: 'GET',
    credentials: 'include',
    headers: buildHeaders(),
  });

  if (!response.ok) {
    let message = 'Gagal mengunduh dokumen privat.';
    try {
      const errData = await response.json();
      if (errData?.error) message = errData.error;
    } catch {
      // ignore parse failure
    }
    throw new ApiError(message, response.status);
  }

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
}
