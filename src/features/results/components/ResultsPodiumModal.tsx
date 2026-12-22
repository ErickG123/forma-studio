import React, { useEffect, useState } from 'react';
import { X, Trophy, Award, Info, FastForward } from 'lucide-react';
import type { CompetitionData } from '@features/competitions';

interface ResultsPodiumModalProps {
  competition: CompetitionData;
  onClose: () => void;
}

export const ResultsPodiumModal: React.FC<ResultsPodiumModalProps> = ({ competition, onClose }) => {
  const [revealStep, setRevealStep] = useState(1); // 1 -> 3º, 2 -> 2º, 3 -> 1º (todos)
  const results = competition.results || [];
  const qualified = results.filter((r) => r.qualified !== false && typeof r.finalScore === 'number');
  const unqualified = results.filter((r) => r.qualified === false || typeof r.finalScore !== 'number');

  const top3 = qualified.slice(0, 3);
  const rest = qualified.slice(3);

  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || top3.length <= 1) {
      setRevealStep(3);
      return;
    }
    const t1 = window.setTimeout(() => setRevealStep(2), 750);
    const t2 = window.setTimeout(() => setRevealStep(3), 1500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [top3.length]);

  const podiumOrder = [top3[1], top3[0], top3[2]].filter(Boolean);
  const isRevealed = (rank: number) => {
    if (revealStep >= 3) return true;
    if (revealStep === 2) return rank >= 2;
    return rank >= 3;
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Palco de Premiação Top 3">
      <div className="modal-card modal-large">
        <div className="modal-header">
          <div>
            <div className="row-gap-xs">
              <Trophy size={18} className="text-accent" />
              <h3>Palco de Premiação — {competition.title}</h3>
            </div>
            <p className="muted-xs">
              {competition.ranked ? 'Partida Ranqueada (Temporada)' : 'Partida Casual'} • Avaliações válidas:{' '}
              <strong>{competition.totalVotes ?? 0}</strong>
            </p>
          </div>
          <div className="row-gap-xs">
            {revealStep < 3 && (
              <button className="btn btn-ghost btn-xs" onClick={() => setRevealStep(3)}>
                <FastForward size={13} /> Pular animação
              </button>
            )}
            <button className="icon-btn" onClick={onClose} aria-label="Fechar premiação">
              <X size={18} />
            </button>
          </div>
        </div>

        {top3.length === 0 ? (
          <div className="empty-state">
            <Award size={28} />
            <p>Nenhuma criação atingiu o quórum mínimo de avaliações para classificação oficial.</p>
          </div>
        ) : (
          <div className="podium-grid">
            {podiumOrder.map((row) => {
              const shown = isRevealed(row.rank);
              return (
                <div
                  key={row.submissionId}
                  className={`podium-slot podium-rank-${row.rank}`}
                  style={{ opacity: shown ? 1 : 0.18, transition: 'opacity 0.4s ease' }}
                >
                  <div className="podium-medal">
                    {row.rank}º lugar{row.tied ? ' (empate)' : ''}
                  </div>
                  <strong className="podium-title">{shown ? row.title : 'Revelando...'}</strong>
                  <div className="muted-sm">{shown ? row.authorName : '—'}</div>
                  <div className="podium-score">
                    {shown && typeof row.finalScore === 'number' ? `${row.finalScore.toFixed(2)} / 5.00` : '--'}
                  </div>
                  <div className="muted-xs">
                    {row.voteCount} voto(s)
                    {row.pointsAwarded > 0 ? ` • +${row.pointsAwarded} pts temporada` : ''}
                  </div>
                  <div className={`podium-pedestal pedestal-${row.rank}`} />
                </div>
              );
            })}
          </div>
        )}

        {(rest.length > 0 || unqualified.length > 0) && (
          <div className="stack-xs" style={{ marginTop: 16 }}>
            <div className="panel-title">Demais participantes</div>
            {rest.map((r) => (
              <div key={r.submissionId} className="list-row">
                <div>
                  <span className={`rank-badge rank-${r.rank}`}>{r.rank}º</span>{' '}
                  <strong>{r.title}</strong>
                  <span className="muted-xs"> — {r.authorName}</span>
                </div>
                <div className="muted-xs">
                  {typeof r.finalScore === 'number' ? `${r.finalScore.toFixed(2)} / 5.00` : 'Sem média'} ({r.voteCount}{' '}
                  voto(s))
                </div>
              </div>
            ))}
            {unqualified.map((r) => (
              <div key={r.submissionId} className="list-row">
                <div>
                  <span className="rank-badge">—</span> <strong>{r.title}</strong>
                  <span className="muted-xs"> — {r.authorName}</span>
                </div>
                <div className="muted-xs">
                  {r.voteCount === 0
                    ? 'Sem avaliações válidas (não classificada)'
                    : `Votos insuficientes (${r.voteCount}/${competition.minVotes || 1})`}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="info-box" style={{ marginTop: 16 }}>
          <Info size={15} />
          <span>
            <strong>Regra oficial:</strong> média aritmética exata das avaliações válidas (exibida com 2 casas decimais). Desempate determinístico pela maior proporção de notas 5; persistindo o empate, a posição é compartilhada (ex.: 1º, 1º, 3º).
          </span>
        </div>
      </div>
    </div>
  );
};
