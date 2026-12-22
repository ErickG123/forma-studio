import type { SceneData } from '@shared/types';

export interface UserProfile {
  id: string;
  displayName: string;
  initials: string;
  avatarColor: string;
  bio: string;
  avatarScene?: SceneData | null;
  privacy: {
    showProfile: boolean;
    showHistory: boolean;
  };
  achievements: string[];
  createdAt: string;
  isSample?: boolean;
}

export interface PlayerProgression {
  xp: number;
  levelName: string;
  nextLevelName: string | null;
  nextLevelXp: number | null;
}

export interface HistoryRow {
  competitionId: string;
  title: string;
  category: string;
  endedAt: string;
  rank: number;
  finalScore: number | null;
  pointsAwarded: number;
  voteCount: number;
}
