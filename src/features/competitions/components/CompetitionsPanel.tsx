import React from 'react';
import { Trophy, Clock, Box, Sparkles, Eye } from 'lucide-react';
import type { SceneData } from '@shared/types';
import type { CompetitionData } from '../model/competition.model';

function formatRemaining(iso: string | null, nowMs: number): string {
  if (!iso) return '--:--';
  const diff = Math.max(0, Math.floor((new Date(iso).getTime() - nowMs) / 1000));
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface CompetitionsPanelProps {
  competitions: CompetitionData[];
  isHost: boolean;
  nowMs: number;
  onOpenEditorForSubmit: (compId: string) => void;
  onOpenTalentShow: (comp: CompetitionData) => void;
  onOpenPodium: (comp: CompetitionData) => void;
  onAdvancePhase: (compId: string) => void;
  onPreviewSubmission: (title: string, subtitle: string, scene: SceneData) => void;
}

export const CompetitionsPanel: React.FC<CompetitionsPanelProps> = ({
  competitions,
  isHost,
  nowMs,
  onOpenEditorForSubmit,
  onOpenTalentShow,
  onOpenPodium,
  onAdvancePhase,
  onPreviewSubmission,
}) => {
  return (
    <section className="room-card">
      <div className="panel-title">
        <Trophy size={14} /> Competições da Sala
      </div>
      {competitions.length === 0 ? (
        <div className="empty-mini">
          Nenhuma competição nesta sala ainda. Clique em <strong>Novo Desafio</strong> para começar.
        </div>
      ) : (
        <div className="stack-sm">
          {competitions.map((comp) => (
            <div key={comp.id} className="comp-box">
              <div className="row-between">
                <div className="row-gap-xs">
                  <span className={`pill-phase phase-${comp.phase}`}>{comp.phase.toUpperCase()}</span>
                  {comp.ranked && <span className="pill-sample">Ranqueada</span>}
                  {comp.isAsync && <span className="pill-tag">Assíncrona</span>}
                </div>
                <div className="row-gap-xs muted-xs">
                  <Clock size={12} />
                  {comp.phase === 'criacao' && formatRemaining(comp.creationEndsAt, nowMs)}
                  {comp.phase === 'votacao' && formatRemaining(comp.votingEndsAt, nowMs)}
                  {comp.phase === 'encerrada' && 'Finalizada'}
                </div>
              </div>
              <h3 style={{ marginTop: 6 }}>{comp.title}</h3>
              <p className="muted-sm">
                <strong>Tema:</strong> {comp.theme} ({comp.category})
              </p>
              <p className="muted-xs" style={{ marginTop: 4 }}>
                Regras: {comp.rules} {comp.blindVoting ? '• Votação cega ativa.' : ''}
              </p>

              <div className="row-gap-xs" style={{ marginTop: 10, flexWrap: 'wrap' }}>
                {comp.phase === 'criacao' && (
                  <button className="btn btn-primary btn-xs" onClick={() => onOpenEditorForSubmit(comp.id)}>
                    <Box size={13} /> Abrir Editor p/ Enviar
                  </button>
                )}
                {comp.phase === 'votacao' && comp.submissions.length > 0 && (
                  <button className="btn btn-accent btn-xs" onClick={() => onOpenTalentShow(comp)}>
                    <Sparkles size={13} /> Abrir Show de Talentos
                  </button>
                )}
                {comp.phase === 'encerrada' && (
                  <button className="btn btn-primary btn-xs" onClick={() => onOpenPodium(comp)}>
                    <Trophy size={13} /> Ver Palco Top 3
                  </button>
                )}
                {isHost && comp.phase !== 'encerrada' && (
                  <button className="btn btn-secondary btn-xs" onClick={() => onAdvancePhase(comp.id)}>
                    Avançar Fase (Host)
                  </button>
                )}
              </div>

              {comp.phase === 'votacao' && comp.submissions.length > 0 && (
                <div className="stack-xs" style={{ marginTop: 10 }}>
                  <div className="muted-xs">Criações enviadas ({comp.submissions.length}):</div>
                  {comp.submissions.map((sub) => (
                    <div key={sub.id} className="list-row">
                      <div>
                        <strong>{sub.title}</strong>
                        <span className="muted-xs"> — {sub.authorName}</span>
                      </div>
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() => onPreviewSubmission(sub.title, sub.authorName, sub.scene)}
                      >
                        <Eye size={13} /> 3D
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {comp.phase === 'encerrada' && comp.results && comp.results.length > 0 && (
                <div className="stack-xs" style={{ marginTop: 10 }}>
                  <div className="muted-xs">
                    <strong>Resultado oficial</strong> ({comp.totalVotes || 0} voto(s) auditado(s)):
                  </div>
                  {comp.results.map((r) => (
                    <div key={r.submissionId} className="list-row">
                      <div>
                        <span className={`rank-badge rank-${r.rank}`}>{r.rank > 0 ? `${r.rank}º` : '—'}</span>{' '}
                        <strong>{r.title}</strong>
                        <span className="muted-xs"> — {r.authorName}</span>
                      </div>
                      <div className="muted-xs">
                        {typeof r.finalScore === 'number' ? `${r.finalScore.toFixed(2)}/5` : 'Sem votos'} • +{r.pointsAwarded} pts
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
