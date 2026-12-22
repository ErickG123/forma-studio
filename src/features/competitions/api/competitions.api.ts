import { httpRequest } from '@shared/lib/http/httpClient';
import type { SceneData } from '@shared/types';
import type { CompetitionData } from '../model/competition.model';

export const competitionsApi = {
  list: () => httpRequest<{ competitions: CompetitionData[] }>('/api/competitions'),

  getRandomTheme: (category = 'all') =>
    httpRequest<{ theme: { category: string; title: string; description: string } }>(
      `/api/themes/random?category=${encodeURIComponent(category)}`
    ),

  create: (payload: {
    roomId?: string;
    title: string;
    theme: string;
    description?: string;
    category: string;
    mode: 'free' | 'guided';
    votingMode?: 'single' | 'criteria';
    ranked?: boolean;
    isAsync?: boolean;
    minVotes?: number;
    rules?: string;
    maxParticipants: number;
    creationDurationMin: number;
    votingDurationMin: number;
    blindVoting: boolean;
    lockAfterSubmit: boolean;
  }) =>
    httpRequest<{ competition: CompetitionData }>('/api/competitions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  advance: (id: string) =>
    httpRequest<{ competition: CompetitionData }>(`/api/competitions/${encodeURIComponent(id)}/advance`, {
      method: 'POST',
    }),

  submit: (
    id: string,
    payload: {
      title: string;
      description: string;
      projectId?: string | null;
      thumbnail?: string | null;
      scene: SceneData;
      acceptedRules: boolean;
    }
  ) =>
    httpRequest<{ competition: CompetitionData }>(`/api/competitions/${encodeURIComponent(id)}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  vote: (
    id: string,
    payload: { submissionId: string; score?: number; creativity?: number; theme?: number; craft?: number }
  ) =>
    httpRequest<{ ok: boolean; competition: CompetitionData }>(`/api/competitions/${encodeURIComponent(id)}/vote`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
