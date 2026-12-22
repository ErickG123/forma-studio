import type { SceneData } from '@shared/types';

export type CompetitionPhase = 'aguardando' | 'criacao' | 'votacao' | 'encerrada';

export interface CompetitionSubmission {
  id: string;
  title: string;
  description: string;
  thumbnail: string | null;
  scene: SceneData;
  submittedAt: string;
  authorId: string;
  authorName: string;
  isOwn: boolean;
  hasVoted: boolean;
  voteCount?: number;
}

export interface CompetitionResultRow {
  submissionId: string;
  authorId: string;
  authorName: string;
  title: string;
  thumbnail: string | null;
  voteCount: number;
  fivesCount?: number;
  qualified?: boolean;
  tied?: boolean;
  finalScore: number | null;
  avgCreativity?: number;
  avgTheme?: number;
  avgCraft?: number;
  rank: number;
  pointsAwarded: number;
}

export interface CompetitionData {
  id: string;
  roomId: string;
  title: string;
  theme: string;
  description: string;
  category: string;
  mode: 'free' | 'guided';
  votingMode?: 'single' | 'criteria';
  ranked?: boolean;
  isAsync?: boolean;
  rules: string;
  maxParticipants: number;
  minVotes?: number;
  blindVoting: boolean;
  lockAfterSubmit: boolean;
  phase: CompetitionPhase;
  hostId: string;
  isSample?: boolean;
  creationDurationMin: number;
  votingDurationMin: number;
  createdAt: string;
  creationEndsAt: string | null;
  votingEndsAt: string | null;
  endedAt: string | null;
  submissions: CompetitionSubmission[];
  results: CompetitionResultRow[] | null;
  totalVotes?: number;
}
