import React, { useEffect, useRef, useState } from 'react';
import { X, Play, Pause, RotateCcw } from 'lucide-react';
import type { SceneData } from '@shared/types';
import { ViewportEngine } from '@engine';

interface ReplayModalProps {
  frames: SceneData[];
  onClose: () => void;
}

export const ReplayModal: React.FC<ReplayModalProps> = ({ frames, onClose }) => {
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speedMs, setSpeedMs] = useState(650);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ViewportEngine | null>(null);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new ViewportEngine(mountRef.current, { readOnly: true });
    engineRef.current = engine;
    if (frames[0]) {
      engine.setLightingPreset(frames[0].lightingPreset || 'studio');
      engine.syncScene(frames[0], null);
      engine.frameSelected(null);
    }
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const f = frames[idx];
    if (f && engineRef.current) {
      engineRef.current.setLightingPreset(f.lightingPreset || 'studio');
      engineRef.current.syncScene(f, null);
    }
  }, [idx, frames]);

  useEffect(() => {
    if (!playing || frames.length <= 1) return;
    const t = window.setInterval(() => {
      setIdx((prev) => (prev + 1 >= frames.length ? 0 : prev + 1));
    }, speedMs);
    return () => clearInterval(t);
  }, [playing, speedMs, frames.length]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Replay da Criação">
      <div className="modal-card modal-large">
        <div className="modal-header">
          <div>
            <h3>Replay / Timelapse da Sessão</h3>
            <p className="muted-xs">
              Checkpoint {idx + 1} de {frames.length} (somente leitura — não altera seu projeto)
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar replay">
            <X size={18} />
          </button>
        </div>

        <div className="preview-canvas-wrap" ref={mountRef} />

        <div className="row-between" style={{ marginTop: 12, gap: 10, flexWrap: 'wrap' }}>
          <div className="row-gap-xs">
            <button className="btn btn-primary btn-sm" onClick={() => setPlaying((p) => !p)}>
              {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? 'Pausar' : 'Reproduzir'}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setIdx(0);
                setPlaying(true);
              }}
            >
              <RotateCcw size={14} /> Início
            </button>
            <select
              className="select-compact"
              value={speedMs}
              onChange={(e) => setSpeedMs(Number(e.target.value))}
            >
              <option value={950}>0.7x</option>
              <option value={650}>1x</option>
              <option value={320}>2x</option>
            </select>
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            value={idx}
            onChange={(e) => {
              setPlaying(false);
              setIdx(Number(e.target.value));
            }}
            style={{ flex: 1, minWidth: 160 }}
          />
        </div>
      </div>
    </div>
  );
};
