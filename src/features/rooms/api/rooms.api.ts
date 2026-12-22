import { httpRequest } from '@shared/lib/http/httpClient';
import type { SceneData } from '@shared/types';
import type { RoomDetail, RoomGameMode, RoomSummary } from '../model/room.model';

export const roomsApi = {
  list: () => httpRequest<{ rooms: RoomSummary[] }>('/api/rooms'),

  create: (payload: {
    name: string;
    description?: string;
    type: 'public' | 'private' | 'competition';
    gameMode?: RoomGameMode;
    maxParticipants: number;
    allowSnapshots?: boolean;
  }) =>
    httpRequest<{ room: RoomSummary }>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDetail: (id: string, code?: string) =>
    httpRequest<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(id)}${code ? `?code=${encodeURIComponent(code)}` : ''}`
    ),

  start: (id: string) =>
    httpRequest<{ room: RoomSummary }>(`/api/rooms/${encodeURIComponent(id)}/start`, { method: 'POST' }),

  rotateCode: (id: string) =>
    httpRequest<{ code: string }>(`/api/rooms/${encodeURIComponent(id)}/rotate-code`, { method: 'POST' }),

  close: (id: string) =>
    httpRequest<{ room: RoomSummary }>(`/api/rooms/${encodeURIComponent(id)}/close`, { method: 'POST' }),

  applyAvatar: (id: string, payload: { scene: SceneData | null; saveToProfile?: boolean }) =>
    httpRequest<{ ok: boolean; avatarVersion: number; avatarScene: SceneData | null; savedToProfile: boolean }>(
      `/api/rooms/${encodeURIComponent(id)}/avatar`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
};
