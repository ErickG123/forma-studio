import React, { useState } from 'react';
import { X, Box, Copy, Trash2, KeyRound, Plus, Award } from 'lucide-react';
import type { ProjectData } from '@features/projects';
import type { RoomGameMode } from '@features/rooms';

interface MyProjectsModalProps {
  projects: ProjectData[];
  onOpen: (project: ProjectData) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onCreateNew: () => void;
  onClose: () => void;
}

export const MyProjectsModal: React.FC<MyProjectsModalProps> = ({
  projects,
  onOpen,
  onDuplicate,
  onDelete,
  onCreateNew,
  onClose,
}) => (
  <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Meus Projetos">
    <div className="modal-card modal-large">
      <div className="modal-header">
        <div>
          <h3>Meus Projetos ({projects.length})</h3>
          <p className="muted-xs">Retome qualquer criação salva no seu modo livre.</p>
        </div>
        <div className="row-gap-xs">
          <button className="btn btn-primary btn-xs" onClick={onCreateNew}>
            <Plus size={13} /> Novo Projeto
          </button>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="empty-state">
          <Box size={28} />
          <p>Você ainda não salvou projetos neste perfil.</p>
          <button className="btn btn-primary btn-sm" onClick={onCreateNew}>
            Criar primeiro modelo 3D
          </button>
        </div>
      ) : (
        <div className="card-grid" style={{ maxHeight: 420, overflowY: 'auto' }}>
          {projects.map((p) => (
            <article key={p.id} className="item-card">
              <div className="card-thumb">
                {p.thumbnail ? <img src={p.thumbnail} alt={p.title} /> : <Box size={30} className="thumb-placeholder" />}
                <span className="pill-tag">{p.isPublic ? 'Público' : 'Privado'}</span>
              </div>
              <div className="card-body">
                <h3>{p.title}</h3>
                <div className="muted-xs">
                  {p.scene.objects.length} objeto(s) • {new Date(p.updatedAt).toLocaleDateString('pt-BR')}
                </div>
              </div>
              <div className="card-footer">
                <button className="btn btn-primary btn-xs" onClick={() => onOpen(p)}>
                  Abrir
                </button>
                <div className="row-gap-xs">
                  <button className="icon-btn" title="Duplicar" onClick={() => onDuplicate(p.id)}>
                    <Copy size={14} />
                  </button>
                  <button className="icon-btn" title="Excluir" onClick={() => onDelete(p.id)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  </div>
);

interface JoinByCodeModalProps {
  onJoin: (roomId: string, code: string) => void;
  onClose: () => void;
}

export const JoinByCodeModal: React.FC<JoinByCodeModalProps> = ({ onJoin, onClose }) => {
  const [input, setInput] = useState('');
  const [code, setCode] = useState('');

  const handleConfirm = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    // Permite colar um link completo (?room=...&code=...) ou informar ID da sala + código
    try {
      const url = new URL(trimmed);
      const rId = url.searchParams.get('room');
      const rCode = url.searchParams.get('code') || code.trim();
      if (rId) {
        onJoin(rId, rCode);
        return;
      }
    } catch {
      // não é URL, segue como ID da sala
    }
    onJoin(trimmed, code.trim().toUpperCase());
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Entrar por código">
      <div className="modal-card">
        <div className="modal-header">
          <div className="row-gap-xs">
            <KeyRound size={16} className="text-accent" />
            <h3>Entrar por Convite ou Código</h3>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <div className="stack-sm">
          <label className="stack-xs">
            <span>Link de convite ou ID da sala</span>
            <input
              className="input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Cole o link de convite ou o ID (ex: room-...)"
            />
          </label>
          <label className="stack-xs">
            <span>Código da sala privada (se aplicável)</span>
            <input
              className="input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Ex: A1B2C3"
            />
          </label>
        </div>
        <div className="modal-footer">
          <button className="btn btn-primary" disabled={!input.trim()} onClick={handleConfirm}>
            Entrar na Sala
          </button>
        </div>
      </div>
    </div>
  );
};

interface QuickCreateRoomModalProps {
  onCreate: (payload: {
    name: string;
    description: string;
    type: 'public' | 'private' | 'competition';
    gameMode: RoomGameMode;
    maxParticipants: number;
  }) => void;
  onClose: () => void;
}

export const QuickCreateRoomModal: React.FC<QuickCreateRoomModalProps> = ({ onCreate, onClose }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'public' | 'private' | 'competition'>('public');
  const [gameMode, setGameMode] = useState<RoomGameMode>('talent_show');
  const [maxParticipants, setMaxParticipants] = useState(12);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Criar Sala">
      <div className="modal-card">
        <div className="modal-header">
          <h3>Criar Nova Sala</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <div className="stack-sm">
          <label className="stack-xs">
            <span>Nome da sala</span>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Arena Criativa da Noite"
            />
          </label>
          <label className="stack-xs">
            <span>Descrição</span>
            <input
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tema ou clima da sala"
            />
          </label>
          <label className="stack-xs">
            <span>Modo de jogo</span>
            <select
              className="select"
              value={gameMode}
              onChange={(e) => setGameMode(e.target.value as RoomGameMode)}
            >
              <option value="talent_show">Show de Talentos (avaliação 1–5)</option>
              <option value="free_social">Modelagem Social Livre</option>
              <option value="speed_challenge">Desafio Rápido</option>
            </select>
          </label>
          <div className="row-gap-xs">
            <label className="stack-xs flex-1">
              <span>Visibilidade</span>
              <select
                className="select"
                value={type}
                onChange={(e) => setType(e.target.value as 'public' | 'private' | 'competition')}
              >
                <option value="public">Pública</option>
                <option value="private">Privada (com código)</option>
                <option value="competition">Competição</option>
              </select>
            </label>
            <label className="stack-xs" style={{ width: 110 }}>
              <span>Limite</span>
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
        </div>
        <div className="modal-footer">
          <button
            className="btn btn-primary"
            disabled={name.trim().length < 2}
            onClick={() => onCreate({ name: name.trim(), description: description.trim(), type, gameMode, maxParticipants })}
          >
            Criar e Entrar
          </button>
        </div>
      </div>
    </div>
  );
};

export const CreditsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Créditos">
    <div className="modal-card">
      <div className="modal-header">
        <div className="row-gap-xs">
          <Award size={18} className="text-accent" />
          <h3>Créditos — Forma Studio</h3>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Fechar">
          <X size={18} />
        </button>
      </div>
      <div className="stack-sm">
        <p className="muted-sm">
          <strong>Forma Studio</strong> é um jogo web multiplayer de modelagem 3D, escultura digital, criação de personagens e competições criativas.
        </p>
        <div className="list-row">
          <span className="muted-xs">Motor 3D</span>
          <strong>Three.js (MIT)</strong>
        </div>
        <div className="list-row">
          <span className="muted-xs">Interface</span>
          <strong>React 19 + TypeScript + Vite</strong>
        </div>
        <div className="list-row">
          <span className="muted-xs">Ícones</span>
          <strong>Lucide Icons (ISC)</strong>
        </div>
        <div className="list-row">
          <span className="muted-xs">Áudio UI</span>
          <strong>Web Audio API (Síntese procedural própria)</strong>
        </div>
        <div className="list-row">
          <span className="muted-xs">Assets 3D</span>
          <strong>Geometria procedural original do Forma Studio</strong>
        </div>
      </div>
    </div>
  </div>
);
