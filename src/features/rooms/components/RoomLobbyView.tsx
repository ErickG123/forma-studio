import React, { useState } from 'react';
import { Users, Plus, Lock } from 'lucide-react';
import { Lobby3D } from '@features/lobby';
import type { RoomGameMode, RoomSummary } from '../model/room.model';

interface RoomLobbyViewProps {
  rooms: RoomSummary[];
  currentUserId?: string;
  onEnterRoom: (roomId: string, code?: string) => void;
  onCreateRoom: (payload: {
    name: string;
    description: string;
    type: 'public' | 'private' | 'competition';
    gameMode: RoomGameMode;
    maxParticipants: number;
  }) => Promise<void>;
  onOpenGallery: () => void;
}

export const RoomLobbyView: React.FC<RoomLobbyViewProps> = ({
  rooms,
  currentUserId,
  onEnterRoom,
  onCreateRoom,
  onOpenGallery,
}) => {
  const [showLobby3D, setShowLobby3D] = useState(true);
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [type, setType] = useState<'public' | 'private' | 'competition'>('public');
  const [gameMode, setGameMode] = useState<RoomGameMode>('free_social');
  const [maxParticipants, setMaxParticipants] = useState(12);
  const [codePromptRoom, setCodePromptRoom] = useState<RoomSummary | null>(null);
  const [joinCode, setJoinCode] = useState('');

  const handleRoomClick = (room: RoomSummary) => {
    if (room.type === 'private' && room.hostId !== currentUserId) {
      setCodePromptRoom(room);
    } else {
      onEnterRoom(room.id);
    }
  };

  return (
    <div className="page-container">
      <div className="section-header">
        <div>
          <h1>Salas & Competições</h1>
          <p className="muted-sm">Caminhe pelo lobby 3D ou escolha uma sala na lista abaixo.</p>
        </div>
        <div className="row-gap-xs">
          <button className="btn btn-secondary btn-sm" onClick={() => setShowLobby3D((v) => !v)}>
            {showLobby3D ? 'Ocultar Lobby 3D' : 'Abrir Lobby 3D'}
          </button>
          <button className="btn btn-primary" onClick={() => setShowCreateRoom(true)}>
            <Plus size={16} /> Nova Sala
          </button>
        </div>
      </div>

      {showLobby3D && (
        <div style={{ marginBottom: 20 }}>
          <Lobby3D
            rooms={rooms}
            onCreateRoom={() => setShowCreateRoom(true)}
            onOpenGallery={onOpenGallery}
            onEnterRoom={(roomId) => {
              const found = rooms.find((r) => r.id === roomId);
              if (found) handleRoomClick(found);
            }}
          />
        </div>
      )}

      <div className="card-grid">
        {rooms.map((room) => (
          <article key={room.id} className="item-card">
            <div className="card-body">
              <div className="row-between">
                <span className={`pill-status pill-${room.type}`}>
                  {room.type === 'private' && <Lock size={11} />}
                  {room.type === 'public' ? 'Pública' : room.type === 'private' ? 'Privada' : 'Competição'}
                </span>
                {room.isSample && <span className="pill-sample">Exemplo</span>}
              </div>
              <h3 style={{ marginTop: 8 }}>{room.name}</h3>
              <p className="muted-sm">{room.description || 'Espaço multiplayer de criação.'}</p>
              {room.activeCompetitionPhase && (
                <div style={{ marginTop: 8 }}>
                  <span className={`pill-phase phase-${room.activeCompetitionPhase}`}>
                    Desafio: {room.activeCompetitionPhase}
                  </span>
                </div>
              )}
            </div>
            <div className="card-footer">
              <span className="muted-xs">
                <Users size={12} /> {room.onlineCount}/{room.maxParticipants}
              </span>
              <button className="btn btn-secondary btn-xs" onClick={() => handleRoomClick(room)}>
                Entrar
              </button>
            </div>
          </article>
        ))}
      </div>

      {showCreateRoom && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Criar Nova Sala</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowCreateRoom(false)}>
                Cancelar
              </button>
            </div>
            <div className="stack-sm">
              <label className="stack-xs">
                <span>Nome da sala</span>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="stack-xs">
                <span>Descrição (opcional)</span>
                <input
                  className="input"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Ex: Vamos modelar mascotes originais!"
                />
              </label>
              <label className="stack-xs">
                <span>Modo de jogo</span>
                <select
                  className="select"
                  value={gameMode}
                  onChange={(e) => setGameMode(e.target.value as RoomGameMode)}
                >
                  <option value="free_social">Modelagem Social Livre</option>
                  <option value="talent_show">Show de Talentos (avaliação 1–5)</option>
                  <option value="speed_challenge">Desafio Rápido</option>
                </select>
              </label>
              <label className="stack-xs">
                <span>Tipo</span>
                <select
                  className="select"
                  value={type}
                  onChange={(e) => setType(e.target.value as 'public' | 'private' | 'competition')}
                >
                  <option value="public">Pública (interação livre)</option>
                  <option value="private">Privada (com código de convite)</option>
                  <option value="competition">Competição (regras e cronômetro)</option>
                </select>
              </label>
              <label className="stack-xs">
                <span>Limite de participantes</span>
                <input
                  className="input"
                  type="number"
                  min={2}
                  max={32}
                  value={maxParticipants}
                  onChange={(e) => setMaxParticipants(Number(e.target.value))}
                />
              </label>
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-primary"
                onClick={() =>
                  void onCreateRoom({ name, description: desc, type, gameMode, maxParticipants }).then(() => {
                    setShowCreateRoom(false);
                    setName('');
                    setDesc('');
                  })
                }
              >
                Criar sala
              </button>
            </div>
          </div>
        </div>
      )}

      {codePromptRoom && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Sala Privada: {codePromptRoom.name}</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setCodePromptRoom(null)}>
                Cancelar
              </button>
            </div>
            <label className="stack-xs">
              <span>Digite o código de convite</span>
              <input
                className="input"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Ex: A1B2C3"
              />
            </label>
            <div className="modal-footer">
              <button
                className="btn btn-primary"
                onClick={() => {
                  const target = codePromptRoom;
                  setCodePromptRoom(null);
                  onEnterRoom(target.id, joinCode.trim());
                }}
              >
                Entrar na sala
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
