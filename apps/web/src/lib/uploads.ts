import { ApiError } from './api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export async function uploadFile(accessToken: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_BASE}/files/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form,
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const data = (await res.json()) as { message?: string };
      if (data.message) message = data.message;
    } catch {
      // ignore
    }
    throw new ApiError(message, res.status);
  }
  return res.json() as Promise<{
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
}

export async function fetchFileDownloadUrl(accessToken: string, fileId: string) {
  const { apiFetch } = await import('./api');
  return apiFetch<{
    url: string;
    originalName: string;
    mimeType: string;
    expiresInSeconds: number;
  }>(`/files/${fileId}/download-url`, { accessToken });
}
