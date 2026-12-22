import { httpRequest } from '@shared/lib/http/httpClient';
import type { RankingRow } from '../model/ranking.model';

export const rankingsApi = {
  list: (period = 'all', category = 'all', scope = 'all') =>
    httpRequest<{ rankings: RankingRow[]; period: string; category: string; scope: string }>(
      `/api/rankings?period=${encodeURIComponent(period)}&category=${encodeURIComponent(category)}&scope=${encodeURIComponent(scope)}`
    ),
};
