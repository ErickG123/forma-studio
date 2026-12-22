import React from 'react';
import { Sparkles, FlipHorizontal, Layers, Shield, Activity } from 'lucide-react';
import type { SculptBrushType, SculptFalloff, SculptSettings } from '@shared/types';
import type { MeshDiagnostics } from '@engine';

const BRUSHES: Array<{ id: SculptBrushType; label: string; tip: string }> = [
  { id: 'draw', label: 'Draw', tip: 'Adiciona volume suave (Clay)' },
  { id: 'subtract', label: 'Subtract', tip: 'Remove volume / esculpe cavidades' },
  { id: 'smooth', label: 'Smooth', tip: 'Suaviza irregularidades (ou segure Shift)' },
  { id: 'inflate', label: 'Inflate', tip: 'Expande ao longo das normais' },
  { id: 'grab', label: 'Grab', tip: 'Arrasta a região no espaço 3D' },
  { id: 'flatten', label: 'Flatten', tip: 'Achata em um plano local' },
  { id: 'pinch', label: 'Pinch', tip: 'Aproxima vértices para vincos' },
  { id: 'crease', label: 'Crease', tip: 'Cria sulcos e detalhes finos' },
  { id: 'mask', label: 'Mask', tip: 'Protege áreas contra deformação' },
];

interface SculptPanelProps {
  objectName: string;
  settings: SculptSettings;
  diagnostics: MeshDiagnostics | null;
  onChange: (next: SculptSettings) => void;
  onSubdivide: () => void;
  onSimplify: () => void;
  onClearMask: () => void;
  onInvertMask: () => void;
  onSmoothMask: () => void;
  onRunDiagnostics: () => void;
}

export const SculptPanel: React.FC<SculptPanelProps> = ({
  objectName,
  settings,
  diagnostics,
  onChange,
  onSubdivide,
  onSimplify,
  onClearMask,
  onInvertMask,
  onSmoothMask,
  onRunDiagnostics,
}) => {
  const activeBrush = BRUSHES.find((b) => b.id === settings.brush);

  return (
    <div className="panel-section">
      <div className="panel-title">
        <Sparkles size={14} /> Escultura Digital
      </div>
      <p className="muted-xs" style={{ marginBottom: 8 }}>
        Malha: <strong>{objectName}</strong> • Segure <kbd>Shift</kbd> p/ Smooth, <kbd>Alt</kbd> p/ Inverter.
      </p>

      {/* Pincéis */}
      <div className="sculpt-brush-grid" style={{ marginBottom: 8 }}>
        {BRUSHES.map((b) => (
          <button
            key={b.id}
            className={`prim-btn ${settings.brush === b.id ? 'active-prim' : ''}`}
            onClick={() => onChange({ ...settings, brush: b.id })}
            title={b.tip}
          >
            {b.label}
          </button>
        ))}
      </div>
      {activeBrush && (
        <div className="info-box" style={{ marginBottom: 10 }}>
          {activeBrush.tip}
        </div>
      )}

      {/* Raio, Força, Espaçamento */}
      <label className="slider-field">
        <div className="field-row">
          <span>Raio do pincel</span>
          <span>{settings.radius.toFixed(2)}</span>
        </div>
        <input
          type="range"
          min={0.08}
          max={1.5}
          step={0.02}
          value={settings.radius}
          onChange={(e) => onChange({ ...settings, radius: Number(e.target.value) })}
        />
      </label>

      <label className="slider-field">
        <div className="field-row">
          <span>Intensidade / Força</span>
          <span>{Math.round(settings.strength * 100)}%</span>
        </div>
        <input
          type="range"
          min={0.05}
          max={1}
          step={0.05}
          value={settings.strength}
          onChange={(e) => onChange({ ...settings, strength: Number(e.target.value) })}
        />
      </label>

      <label className="slider-field">
        <div className="field-row">
          <span>Espaçamento</span>
          <span>{Math.round(settings.spacing * 100)}%</span>
        </div>
        <input
          type="range"
          min={0.08}
          max={0.5}
          step={0.02}
          value={settings.spacing}
          onChange={(e) => onChange({ ...settings, spacing: Number(e.target.value) })}
        />
      </label>

      <div className="muted-xs" style={{ marginBottom: 4 }}>
        Curva (Falloff)
      </div>
      <div className="segmented" style={{ marginBottom: 10 }}>
        {(['smooth', 'linear', 'sharp'] as SculptFalloff[]).map((f) => (
          <button
            key={f}
            className={settings.falloff === f ? 'active' : ''}
            onClick={() => onChange({ ...settings, falloff: f })}
          >
            {f === 'smooth' ? 'Suave' : f === 'linear' ? 'Linear' : 'Firme'}
          </button>
        ))}
      </div>

      {/* Simetria 3D */}
      <div className="panel-title" style={{ marginTop: 8 }}>
        <FlipHorizontal size={13} /> Simetria 3D (Local)
      </div>
      <div className="row-gap-xs" style={{ marginBottom: 10 }}>
        {(['x', 'y', 'z'] as const).map((axis) => (
          <button
            key={axis}
            className={`btn btn-xs flex-1 ${settings.symmetry[axis] ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() =>
              onChange({
                ...settings,
                symmetry: { ...settings.symmetry, [axis]: !settings.symmetry[axis] },
              })
            }
          >
            Eixo {axis.toUpperCase()}
          </button>
        ))}
      </div>

      <div className="stack-xs" style={{ marginBottom: 10 }}>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={settings.invert}
            onChange={(e) => onChange({ ...settings, invert: e.target.checked })}
          />
          Inverter direção (Subtrair / Remover)
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={settings.frontFacesOnly}
            onChange={(e) => onChange({ ...settings, frontFacesOnly: e.target.checked })}
          />
          Somente faces voltadas à câmera
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={settings.usePressure}
            onChange={(e) => onChange({ ...settings, usePressure: e.target.checked })}
          />
          Usar pressão da caneta (se disponível)
        </label>
      </div>

      {/* Resolução / Densidade */}
      <div className="panel-title">
        <Layers size={13} /> Resolução & Densidade
      </div>
      <div className="row-gap-xs" style={{ marginBottom: 10 }}>
        <button className="btn btn-secondary btn-xs flex-1" onClick={onSubdivide}>
          + Subdividir
        </button>
        <button className="btn btn-secondary btn-xs flex-1" onClick={onSimplify}>
          - Simplificar
        </button>
      </div>

      {/* Máscara */}
      <div className="panel-title">
        <Shield size={13} /> Máscara de Proteção
      </div>
      <div className="row-gap-xs" style={{ marginBottom: 10 }}>
        <button className="btn btn-ghost btn-xs flex-1" onClick={onClearMask}>
          Limpar
        </button>
        <button className="btn btn-ghost btn-xs flex-1" onClick={onInvertMask}>
          Inverter
        </button>
        <button className="btn btn-ghost btn-xs flex-1" onClick={onSmoothMask}>
          Suavizar
        </button>
      </div>

      {/* Diagnóstico Técnico Local */}
      <div className="panel-title">
        <Activity size={13} /> Diagnóstico Local
      </div>
      <button className="btn btn-ghost btn-xs" style={{ width: '100%', marginBottom: 6 }} onClick={onRunDiagnostics}>
        Analisar Malha
      </button>
      {diagnostics && (
        <div className="empty-mini" style={{ textAlign: 'left' }}>
          <div>
            <strong>{diagnostics.uniqueVertices}</strong> vértices únicos · <strong>{diagnostics.triangles}</strong> triângulos
          </div>
          <div>Degenerados: {diagnostics.degenerateTriangles}</div>
          <div style={{ marginTop: 4 }}>{diagnostics.sculptTip}</div>
        </div>
      )}
    </div>
  );
};
