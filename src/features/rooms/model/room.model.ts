import type { SceneData } from '@shared/types';
import type { CompetitionData, CompetitionPhase } from '@features/competitions';

export type RoomGameMode = 'free_social' | 'speed_challenge' | 'talent_show';
export type RoomStatus = 'waiting' | 'in_progress' | 'closed';

export interface RoomSummary {
  id: string;
  name: string;
  description: string;
  type: 'public' | 'private' | 'competition';
  gameMode: RoomGameMode;
  status: RoomStatus;
  hasCode: boolean;
  code?: string | null;
  hostId: string;
  maxParticipants: number;
  onlineCount: number;
  chatLocked: boolean;
  allowSnapshots: boolean;
  isSample?: boolean;
  activeCompetitionId?: string | null;
  activeCompetitionPhase?: CompetitionPhase | null;
  createdAt: string;
}

export interface RoomParticipant {
  userId: string;
  displayName: string;
  avatarColor: string;
  initials: string;
  status: 'online' | 'modelando' | 'pronto';
  snapshot: string | null;
  avatarScene?: SceneData | null;
  avatarVersion?: number;
  x?: number;
  y?: number;
  z?: number;
  rotY?: number;
  muted?: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
  kind: 'user' | 'system';
}

export interface SocialReaction {
  id: string;
  senderId: string;
  senderName: string;
  emoji: string;
  createdAt: string;
}

export interface RoomDetail extends RoomSummary {
  messages: ChatMessage[];
  participants: RoomParticipant[];
  competitions: CompetitionData[];
}
