import { httpRequest, setStoredToken } from '@shared/lib/http/httpClient';
import type { HistoryRow, PlayerProgression, UserProfile } from '../model/profile.model';

export const profileApi = {
  ensureSession: async (displayName?: string) => {
    const res = await httpRequest<{ user: UserProfile; token: string }>('/api/session', {
      method: 'POST',
      body: JSON.stringify({ displayName }),
    });
    setStoredToken(res.token);
    return res;
  },

  getProfile: () =>
    httpRequest<{ user: UserProfile; history: HistoryRow[]; progression?: PlayerProgression }>('/api/profile'),

  updateProfile: (payload: Partial<UserProfile>) =>
    httpRequest<{ user: UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
