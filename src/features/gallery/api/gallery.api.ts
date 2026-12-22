import { httpRequest } from '@shared/lib/http/httpClient';
import type { ProjectData } from '@features/projects';

export const galleryApi = {
  list: (params: { q?: string; category?: string; sort?: string }) => {
    const qs = new URLSearchParams({ scope: 'gallery' });
    if (params.q) qs.set('q', params.q);
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.sort) qs.set('sort', params.sort);
    return httpRequest<{ projects: ProjectData[] }>(`/api/projects?${qs.toString()}`);
  },

  toggleLike: (id: string) =>
    httpRequest<{ likeCount: number; likedByMe: boolean }>(`/api/projects/${encodeURIComponent(id)}/like`, {
      method: 'POST',
    }),

  addComment: (id: string, text: string) =>
    httpRequest<{ comment: { id: string; authorName: string; text: string; createdAt: string } }>(
      `/api/projects/${encodeURIComponent(id)}/comments`,
      { method: 'POST', body: JSON.stringify({ text }) }
    ),
};
