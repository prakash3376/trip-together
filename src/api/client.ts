const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

type PhotoUpload = { method: 'POST'; body: FormData; onUploadProgress: (percent: number) => void };
export type ApiOptions = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: object } | PhotoUpload;

export async function apiRequest<T>(path: string, options: ApiOptions = {}, token?: string): Promise<T> {
  if (!apiUrl) throw new Error('Set EXPO_PUBLIC_API_URL in the app .env file and restart Expo.');
  if ('onUploadProgress' in options) return uploadPhoto<T>(`${apiUrl}${path}`, options, token);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body) headers['Content-Type'] = 'application/json';

  try {
    let response: Response;
    try {
      response = await fetch(`${apiUrl}${path}`, {
        method: options.method ?? 'GET',
        headers,
        body: options.body && JSON.stringify(options.body),
        signal: controller.signal,
      });
    } catch {
      throw new Error('Could not reach the Trip Together API. Check the server and your Wi-Fi connection.');
    }

    if (response.status === 204) return undefined as T;
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(response.status, data?.message ?? 'The request failed. Try again.');
    if (data === null) throw new Error('The API returned an unexpected response.');
    return data as T;
  } finally {
    clearTimeout(timeout);
  }
}

function uploadPhoto<T>(url: string, options: PhotoUpload, token?: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.timeout = 120000;
    request.setRequestHeader('Accept', 'application/json');
    if (token) request.setRequestHeader('Authorization', `Bearer ${token}`);
    request.upload.onprogress = ({ loaded, total }) => {
      if (total > 0) options.onUploadProgress(Math.min(100, Math.floor(100 * loaded / total)));
    };
    request.upload.onload = () => options.onUploadProgress(100);
    request.onerror = () => reject(new Error('The upload connection was interrupted. Try again.'));
    request.ontimeout = () => reject(new Error('The upload timed out. Try again.'));
    request.onabort = () => reject(new Error('The upload was interrupted. Try again.'));
    request.onload = () => {
      let data;
      try { data = JSON.parse(request.responseText); } catch { data = null; }
      if (request.status < 200 || request.status >= 300) {
        reject(new ApiError(request.status, data?.message ?? 'The photo could not be uploaded. Try again.'));
      } else if (!data?.id) {
        reject(new Error('The API did not confirm the upload. Try again.'));
      } else {
        resolve(data as T);
      }
    };
    request.send(options.body);
  });
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}
