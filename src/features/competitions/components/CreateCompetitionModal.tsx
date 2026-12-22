import React, { useState } from 'react';
import { Dice5 } from 'lucide-react';
import { CATEGORIES } from '@shared/types';
import { competitionsApi } from '../api/competitions.api';
import type { CompetitionData } from '../model/competition.model';

interface CreateCompetitionModalProps {
  roomId: string;
  maxParticipants: number;
  onCreated: (comp: CompetitionData) => void;
  onNotify: (text: string, kind?: 'info' | 'success' | 'warning' | 'error') => void;
  onClose: () => void;
}

export const CreateCompetitionModal: React.FC<CreateCompetitionModalProps> = ({
  roomId,
  maxParticipants,
  onCreated,
  onNotify,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [theme, setTheme] = useState('');
  const [category, setCategory] = useState('anime');
  const [mode, setMode] = useState<'free' | 'guided'>('guided');
  const [votingMode, setVotingMode] = useState<'single' | 'criteria'>('single');
  const [ranked, setRanked] = useState(false);
  const [isAsync, setIsAsync] = useState(false);
  const [createMin, setCreateMin] = useState(15);
  const [voteMin, setVoteMin] = useState(10);
  const [blind, setBlind] = useState(true);
  const [lock, setLock] = useState(true);

  const handleRandomTheme = async () => {
    try {
      const res = await competitionsApi.getRandomTheme(category);
      setTheme(res.theme.title);
      if (!title) setTitle(`Desafio: ${res.theme.title}`);
      onNotify('Tema original sorteado!', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao sortear tema.', 'error');
    }
  };

  const handleSubmit = async () => {
    try {
      const res = await competitionsApi.create({
        roomId,
        title: title.trim() || 'Desafio Criativo 3D',
        theme: theme.trim() || 'Tema livre original',
        category,
        mode,
        votingMode,
        ranked,
        isAsync,
        maxParticipants,
        creationDurationMin: createMin,
        votingDurationMin: voteMin,
        blindVoting: blind,
        lockAfterSubmit: lock,
      });
      onCreated(res.competition);
      onNotify('Competição iniciada! O cronômetro está ativo.', 'success');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao criar competição.', 'error');
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <h3>Criar Desafio / Competição</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancelar
          </button>
        </div>
        <div className="stack-sm">
          <div className="row-gap-xs">
            <select
              className="select flex-1"
              value={mode}
              onChange={(e) => setMode(e.target.value as 'free' | 'guided')}
            >
              <option value="guided">Tema guiado (sorteio original)</option>
              <option value="free">Tema livre</option>
            </select>
            <select className="select flex-1" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="row-gap-xs">
            <input
              className="input flex-1"
              placeholder="Tema (ex: Mascote de fantasia original)"
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
            />
            <button className="btn btn-secondary btn-sm" onClick={() => void handleRandomTheme()}>
              <Dice5 size={15} /> Sortear
            </button>
          </div>
          <input
            className="input"
            placeholder="Título da competição"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div className="row-gap-xs">
            <label className="stack-xs flex-1">
              <span className="muted-xs">Criação (min)</span>
              <input
                className="input"
                type="number"
                min={1}
                max={10080}
                value={createMin}
                onChange={(e) => setCreateMin(Number(e.target.value))}
              />
            </label>
            <label className="stack-xs flex-1">
              <span className="muted-xs">Votação (min)</span>
              <input
                className="input"
                type="number"
                min={1}
                max={10080}
                value={voteMin}
                onChange={(e) => setVoteMin(Number(e.target.value))}
              />
            </label>
          </div>
          <label className="stack-xs">
            <span className="muted-xs">Modo de avaliação</span>
            <select
              className="select"
              value={votingMode}
              onChange={(e) => setVotingMode(e.target.value as 'single' | 'criteria')}
            >
              <option value="single">Nota única (1 a 5 — Show de Talentos)</option>
              <option value="criteria">Por critérios (Criatividade, Tema, Acabamento)</option>
            </select>
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={ranked} onChange={(e) => setRanked(e.target.checked)} />
            Partida Ranqueada de Temporada (100 / 60 / 30 pts)
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={isAsync} onChange={(e) => setIsAsync(e.target.checked)} />
            Desafio Assíncrono (prazos independentes sem presença simultânea)
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={blind} onChange={(e) => setBlind(e.target.checked)} />
            Votação cega (oculta autoria durante a votação)
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />
            Bloquear edição após envio final
          </label>
        </div>
        <div className="modal-footer">
          <button className="btn btn-primary" onClick={() => void handleSubmit()}>
            Iniciar Competição
          </button>
        </div>
      </div>
    </div>
  );
};
