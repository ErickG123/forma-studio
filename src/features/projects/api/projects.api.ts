import { httpRequest } from '@shared/lib/http/httpClient';
import type { SceneData } from '@shared/types';
import type { ProjectData } from '../model/project.model';

export const projectsApi = {
  listMine: () => httpRequest<{ projects: ProjectData[] }>('/api/projects?scope=mine'),

  getById: (id: string) => httpRequest<{ project: ProjectData }>(`/api/projects/${encodeURIComponent(id)}`),

  create: (payload: {
    title: string;
    description?: string;
    category?: string;
    isPublic?: boolean;
    thumbnail?: string | null;
    scene: SceneData;
  }) =>
    httpRequest<{ project: ProjectData }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (
    id: string,
    payload: Partial<{
      title: string;
      description: string;
      category: string;
      isPublic: boolean;
      thumbnail: string | null;
      scene: SceneData;
      saveVersion: boolean;
      versionLabel: string;
    }>
  ) =>
    httpRequest<{ project: ProjectData }>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  remove: (id: string) =>
    httpRequest<{ ok: boolean }>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  duplicate: (id: string) =>
    httpRequest<{ project: ProjectData }>(`/api/projects/${encodeURIComponent(id)}/duplicate`, { method: 'POST' }),
};
