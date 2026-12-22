import { ReconnectingSocketClient, type WsConnectionState } from '@shared/lib/realtime/roomSocketClient';
import type { CompetitionData } from '@features/competitions';
import type { ChatMessage, RoomParticipant, RoomStatus, SocialReaction } from '../model/room.model';

export interface RoomRealtimeHandlers {
  onStateChange?: (state: WsConnectionState) => void;
  onPresence?: (participants: RoomParticipant[]) => void;
  onChat?: (message: ChatMessage) => void;
  onReaction?: (reaction: SocialReaction) => void;
  onCompetitionUpdate?: (comp: CompetitionData) => void;
  onRoomFlags?: (flags: { chatLocked: boolean; status?: RoomStatus }) => void;
  onError?: (error: string) => void;
  onKicked?: (reason: string) => void;
}

export class RoomRealtimeAdapter {
  private socket: ReconnectingSocketClient;

  constructor(handlers: RoomRealtimeHandlers) {
    this.socket = new ReconnectingSocketClient({
      onStateChange: handlers.onStateChange,
      onMessage: (data) => {
        if (data.type === 'joined' || data.type === 'presence') {
          handlers.onPresence?.(data.participants as RoomParticipant[]);
        } else if (data.type === 'chat') {
          handlers.onChat?.(data.message as ChatMessage);
        } else if (data.type === 'reaction') {
          handlers.onReaction?.(data.reaction as SocialReaction);
        } else if (data.type === 'competition_updated') {
          handlers.onCompetitionUpdate?.(data.competition as CompetitionData);
        } else if (data.type === 'room_flags') {
          handlers.onRoomFlags?.({
            chatLocked: Boolean(data.chatLocked),
            status: data.status as RoomStatus | undefined,
          });
        } else if (data.type === 'error') {
          handlers.onError?.(String(data.error || 'Erro na sala.'));
        } else if (data.type === 'kicked') {
          this.socket.disconnect();
          handlers.onKicked?.(String(data.reason || 'Removido da sala.'));
        }
      },
    });
  }

  public join(roomId: string, code?: string) {
    this.socket.connect((token) => ({ type: 'join', roomId, code, token }));
  }

  public sendStatus(status: 'online' | 'modelando' | 'pronto') {
    this.socket.send({ type: 'status', status });
  }

  public sendRoomMove(x: number, y: number, z: number, rotY: number) {
    this.socket.send({ type: 'room_move', x, y, z, rotY });
  }

  public sendChat(text: string) {
    this.socket.send({ type: 'chat', text });
  }

  public sendReaction(emoji: string) {
    this.socket.send({ type: 'reaction', emoji });
  }

  public lockChat(locked: boolean) {
    this.socket.send({ type: 'mod_lock_chat', locked });
  }

  public kickUser(targetUserId: string) {
    this.socket.send({ type: 'mod_kick', targetUserId });
  }

  public disconnect() {
    this.socket.disconnect();
  }
}

export type { WsConnectionState };
