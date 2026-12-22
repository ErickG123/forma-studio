export interface LobbyPlayer {
  userId: string;
  displayName: string;
  avatarColor: string;
  initials: string;
  x: number;
  z: number;
  rotY: number;
}

export interface LobbyRoomSlot {
  id: string;
  name: string;
  type: 'public' | 'private' | 'competition';
  status: 'waiting' | 'in_progress' | 'closed';
  onlineCount: number;
  maxParticipants: number;
}
