export interface RankingRow {
  playerId: string;
  displayName: string;
  avatarColor: string;
  initials: string;
  isSample?: boolean;
  points: number;
  wins: number;
  podiums: number;
  competitions: number;
  avgScore: number;
}
