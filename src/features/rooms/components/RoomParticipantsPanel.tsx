import React from 'react';
import { Users, VolumeX, Flag, Shield, Crown } from 'lucide-react';
import type { RoomParticipant } from '../model/room.model';

interface RoomParticipantsPanelProps {
  participants: RoomParticipant[];
  maxParticipants: number;
  hostId: string;
  currentUserId?: string;
  isHost: boolean;
  myStatus: 'online' | 'modelando' | 'pronto';
  mutedIds: string[];
  onStatusChange: (status: 'online' | 'modelando' | 'pronto') => void;
  onToggleMute: (userId: string) => void;
  onReportUser: (userId: string) => void;
  onKickUser: (userId: string) => void;
}

export const RoomParticipantsPanel: React.FC<RoomParticipantsPanelProps> = ({
  participants,
  maxParticipants,
  hostId,
  currentUserId,
  isHost,
  myStatus,
  mutedIds,
  onStatusChange,
  onToggleMute,
  onReportUser,
  onKickUser,
}) => {
  return (
    <aside className="room-card">
      <div className="panel-title">
        <Users size={14} /> Participantes ({participants.length}/{maxParticipants})
      </div>
      <label className="stack-xs" style={{ marginBottom: 10 }}>
        <span className="muted-xs">Seu estado</span>
        <select
          className="select-compact"
          value={myStatus}
          onChange={(e) => onStatusChange(e.target.value as 'online' | 'modelando' | 'pronto')}
        >
          <option value="online">Online</option>
          <option value="modelando">Modelando</option>
          <option value="pronto">Pronto p/ envio</option>
        </select>
      </label>
      <div className="stack-xs">
        {participants.map((p) => (
          <div key={p.userId} className="participant-row">
            <div className="row-gap-sm">
              <span className="avatar-dot" style={{ background: p.avatarColor }}>
                {p.initials}
              </span>
              <div>
                <div className="participant-name">
                  {p.displayName}{' '}
                  {p.userId === hostId && (
                    <span className="pill-sample" style={{ padding: '1px 5px', fontSize: 10 }}>
                      <Crown size={10} /> Anfitrião
                    </span>
                  )}
                </div>
                <div className="muted-xs">{p.status}</div>
              </div>
            </div>
            {p.userId !== currentUserId && (
              <div className="row-gap-xs">
                <button
                  className="mini-btn"
                  title={mutedIds.includes(p.userId) ? 'Reativar chat' : 'Silenciar'}
                  onClick={() => onToggleMute(p.userId)}
                >
                  <VolumeX size={13} />
                </button>
                <button className="mini-btn" title="Denunciar jogador" onClick={() => onReportUser(p.userId)}>
                  <Flag size={13} />
                </button>
                {isHost && (
                  <button className="mini-btn" title="Remover da sala (Host)" onClick={() => onKickUser(p.userId)}>
                    <Shield size={13} />
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
};
