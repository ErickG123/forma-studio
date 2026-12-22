import React, { useEffect, useRef, useState } from 'react';
import { X, ChevronLeft, ChevronRight, Star, Sparkles, PartyPopper } from 'lucide-react';
import type { CompetitionData } from '@features/competitions';
import { ViewportEngine } from '@engine';

const SCORE_LABELS: Record<number, string> = {
  1: 'Muito abaixo das expectativas',
  2: 'Precisa melhorar',
  3: 'Bom',
  4: 'Muito bom',
  5: 'Excelente',
};

interface TalentShowModalProps {
  competition: CompetitionData;
  onVote: (payload: { submissionId: string; score?: number; creativity?: number; theme?: number; craft?: number }) => Promise<void>;
  onClose: () => void;
}

export const TalentShowModal: React.FC<TalentShowModalProps> = ({ competition, onVote, onClose }) => {
  const [index, setIndex] = useState(0);
  const [selectedScore, setSelectedScore] = useState<number>(4);
  const [critScores, setCritScores] = useState({ creativity: 4, theme: 4, craft: 4 });
  const [applauseCount, setApplauseCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ViewportEngine | null>(null);

  const submissions = competition.submissions || [];
  const current = submissions[index] || null;
  const isCriteriaMode = competition.votingMode === 'criteria';

  useEffect(() => {
    if (!mountRef.current || !current) return;
    const engine = new ViewportEngine(mountRef.current, { readOnly: true });
    engine.setLightingPreset('dramatic');
    engine.syncScene(current.scene, null);
    engine.frameSelected(null);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [current?.id]);

  const handleConfirmVote = async () => {
    if (!current || submitting) return;
    setSubmitting(true);
    try {
      if (isCriteriaMode) {
        await onVote({ submissionId: current.id, ...critScores });
      } else {
        await onVote({ submissionId: current.id, score: selectedScore });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!current) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Show de Talentos 3D">
      <div className="modal-card modal-stage">
        <div className="modal-header">
          <div>
            <div className="row-gap-xs">
              <Sparkles size={16} className="text-accent" />
              <h3>Palco Show de Talentos — {competition.title}</h3>
            </div>
            <p className="muted-xs">
              Tema: <strong>{competition.theme}</strong> • Modo:{' '}
              <strong>{isCriteriaMode ? 'Por Critérios (1–5)' : 'Nota Única (1–5)'}</strong>
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar palco">
            <X size={18} />
          </button>
        </div>

        <div className="stage-canvas-wrap" ref={mountRef} />

        <div className="stage-info-bar">
          <div>
            <div className="row-gap-xs">
              <span className="pill-phase phase-votacao">
                Apresentação {index + 1} de {submissions.length}
              </span>
              <button
                className="btn btn-ghost btn-xs"
                onClick={() => setApplauseCount((c) => c + 1)}
                title="Aplaudir apresentação (não altera a nota oficial)"
              >
                <PartyPopper size={13} /> Aplaudir {applauseCount > 0 ? `(${applauseCount})` : ''}
              </button>
            </div>
            <h2 style={{ marginTop: 6 }}>{current.title}</h2>
            <p className="muted-sm">
              {current.authorName}
              {competition.blindVoting ? ' (avaliação anônima — autoria revelada ao final)' : ''}
            </p>
            {current.description && <p className="muted-xs" style={{ marginTop: 4 }}>{current.description}</p>}
            <p className="muted-xs" style={{ marginTop: 4 }}>
              Avaliações recebidas: <strong>{current.voteCount ?? 0}</strong> (notas individuais ocultas até o encerramento)
            </p>
          </div>

          <div className="row-gap-xs">
            <button
              className="btn btn-secondary btn-sm"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft size={16} /> Anterior
            </button>
            <button
              className="btn btn-secondary btn-sm"
              disabled={index >= submissions.length - 1}
              onClick={() => setIndex((i) => Math.min(submissions.length - 1, i + 1))}
            >
              Próxima <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="stage-vote-panel">
          {current.isOwn ? (
            <div className="muted-sm">Esta é a sua própria criação — autoavaliação não é permitida.</div>
          ) : current.hasVoted ? (
            <div className="text-accent">
              <strong>Avaliação registrada!</strong> Você já votou nesta criação.
            </div>
          ) : competition.phase !== 'votacao' ? (
            <div className="muted-sm">A votação só está aberta durante a fase de votação.</div>
          ) : isCriteriaMode ? (
            <div className="stack-sm">
              <div className="muted-xs">Avalie cada critério de <strong>1 (menor)</strong> a <strong>5 (maior)</strong>:</div>
              <div className="row-gap-sm" style={{ flexWrap: 'wrap' }}>
                {(['creativity', 'theme', 'craft'] as const).map((k) => (
                  <label key={k} className="row-gap-xs">
                    <span className="muted-xs">
                      {k === 'creativity' ? 'Criatividade' : k === 'theme' ? 'Tema' : 'Acabamento'}:
                    </span>
                    <select
                      className="select-compact"
                      value={critScores[k]}
                      onChange={(e) => setCritScores((prev) => ({ ...prev, [k]: Number(e.target.value) }))}
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n} — {SCORE_LABELS[n]}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <button className="btn btn-primary btn-sm" disabled={submitting} onClick={() => void handleConfirmVote()}>
                  {submitting ? 'Enviando...' : 'Confirmar Avaliação'}
                </button>
              </div>
            </div>
          ) : (
            <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div className="muted-xs" style={{ marginBottom: 4 }}>
                  Nota selecionada: <strong>{selectedScore} — {SCORE_LABELS[selectedScore]}</strong>
                </div>
                <div className="row-gap-xs">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      className={`star-score-btn ${selectedScore === n ? 'active' : ''}`}
                      onClick={() => setSelectedScore(n)}
                      title={`${n} — ${SCORE_LABELS[n]}`}
                    >
                      <Star size={14} fill={n <= selectedScore ? 'currentColor' : 'none'} /> {n}
                    </button>
                  ))}
                </div>
              </div>
              <button
                className="btn btn-primary"
                disabled={submitting}
                onClick={() => void handleConfirmVote()}
              >
                {submitting ? 'Enviando...' : `Confirmar Nota ${selectedScore}`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
