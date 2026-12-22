import React, { useState } from 'react';
import { Bone, Combine, Layers, Eye, EyeOff, Trash2, ArrowUp, ArrowDown, Plus, Sparkles } from 'lucide-react';
import type {
  AnimationClipName,
  CsgOperation,
  ObjectModifier,
  RigPresetType,
  SceneObjectData,
} from '@shared/types';

interface Props {
  selectedObj: SceneObjectData;
  allObjects: SceneObjectData[];
  paintColor: string;
  onCreateRig: (preset: RigPresetType) => void;
  onRemoveRig: () => void;
  onSetRigClip: (clip: AnimationClipName) => void;
  onSetRigPose: (poseId: string | null) => void;
  onRunCsg: (targetBId: string, op: CsgOperation) => void;
  onAddModifier: (mod: ObjectModifier) => void;
  onToggleModifier: (modId: string) => void;
  onRemoveModifier: (modId: string) => void;
  onApplyModifiers: () => void;
  onInitUVPaint: () => void;
  onAddUVLayer: () => void;
  onSelectUVLayer: (layerId: string) => void;
  onToggleUVLayer: (layerId: string) => void;
  onOpacityUVLayer: (layerId: string, opacity: number) => void;
  onReorderUVLayer: (fromIdx: number, toIdx: number) => void;
  onMergeUVLayerDown: (idx: number) => void;
  onDeleteUVLayer: (layerId: string) => void;
  onStampUVBrush: () => void;
  onFillUVGradient: () => void;
}

export const AdvancedStudioPanel: React.FC<Props> = ({
  selectedObj,
  allObjects,
  onCreateRig,
  onRemoveRig,
  onSetRigClip,
  onSetRigPose,
  onRunCsg,
  onAddModifier,
  onToggleModifier,
  onRemoveModifier,
  onApplyModifiers,
  onInitUVPaint,
  onAddUVLayer,
  onSelectUVLayer,
  onToggleUVLayer,
  onOpacityUVLayer,
  onReorderUVLayer,
  onMergeUVLayerDown,
  onDeleteUVLayer,
  onStampUVBrush,
  onFillUVGradient,
}) => {
  const otherMeshes = allObjects.filter((o) => o.id !== selectedObj.id && o.type !== 'group');
  const [csgTargetId, setCsgTargetId] = useState<string>(otherMeshes[0]?.id || '');

  const effectiveTargetId =
    otherMeshes.some((o) => o.id === csgTargetId) ? csgTargetId : otherMeshes[0]?.id || '';

  return (
    <>
      {/* CHARACTER V2: Rigging, Skinning & Animações */}
      <div className="panel-section" data-testid="rig-panel">
        <div className="panel-title">
          <Bone size={13} style={{ display: 'inline', marginRight: 5 }} />
          Rigging & Animação
        </div>

        {!selectedObj.rig ? (
          <>
            <p className="muted-sm" style={{ marginBottom: 6 }}>
              Adicione um esqueleto articulado real (SkinnedMesh) para animar este personagem no Menu, Lobby e Palco.
            </p>
            <div className="btn-grid-2">
              <button className="btn btn-secondary btn-sm" onClick={() => onCreateRig('humanoid')}>
                Rig Humanoide
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => onCreateRig('quadruped')}>
                Rig Quadrúpede
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="badge-row" style={{ marginBottom: 6 }}>
              <span className="pill-badge">
                {selectedObj.rig.preset === 'humanoid' ? 'Humanoide' : 'Quadrúpede'} · {selectedObj.rig.bones.length} ossos
              </span>
              <span className="pill-badge" style={{ color: '#22c55e' }}>Skinning ativo</span>
            </div>

            <label className="field-row">
              <span>Animação</span>
              <select
                className="select-compact"
                aria-label="Clipe de animação do rig"
                value={selectedObj.rig.activeClip || 'idle'}
                onChange={(e) => onSetRigClip(e.target.value as AnimationClipName)}
              >
                <option value="rest">Rest Pose</option>
                <option value="idle">Idle (Respiração)</option>
                <option value="walk">Walk (Caminhar)</option>
                <option value="run">Run (Correr)</option>
                <option value="wave">Wave (Acenar)</option>
                <option value="celebrate">Celebrate (Celebrar)</option>
              </select>
            </label>

            {selectedObj.rig.poses && selectedObj.rig.poses.length > 0 && (
              <label className="field-row" style={{ marginTop: 6 }}>
                <span>Pose fixa</span>
                <select
                  className="select-compact"
                  aria-label="Pose do personagem"
                  value={selectedObj.rig.activePoseId || ''}
                  onChange={(e) => onSetRigPose(e.target.value || null)}
                >
                  <option value="">Usar animação contínua</option>
                  {selectedObj.rig.poses.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              className="btn btn-ghost btn-sm"
              style={{ width: '100%', marginTop: 8 }}
              onClick={onRemoveRig}
            >
              Remover Rig
            </button>
          </>
        )}
      </div>

      {/* MODELING V3: Booleanas CSG & Modificadores */}
      <div className="panel-section" data-testid="csg-modifiers-panel">
        <div className="panel-title">
          <Combine size={13} style={{ display: 'inline', marginRight: 5 }} />
          Booleanas CSG & Modificadores
        </div>

        {otherMeshes.length === 0 ? (
          <p className="muted-sm">Adicione um segundo objeto na cena para combinar via CSG (União, Diferença ou Interseção).</p>
        ) : (
          <>
            <label className="field-row">
              <span>Objeto B</span>
              <select
                className="select-compact"
                aria-label="Segundo objeto para operação CSG"
                value={effectiveTargetId}
                onChange={(e) => setCsgTargetId(e.target.value)}
              >
                {otherMeshes.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="btn-grid-3" style={{ marginTop: 6 }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => effectiveTargetId && onRunCsg(effectiveTargetId, 'union')}
                title="União geométrica real A ∪ B"
              >
                União
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => effectiveTargetId && onRunCsg(effectiveTargetId, 'difference')}
                title="Subtrai objeto B de A (A − B)"
              >
                Diferença
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => effectiveTargetId && onRunCsg(effectiveTargetId, 'intersection')}
                title="Mantém apenas interseção A ∩ B"
              >
                Interseção
              </button>
            </div>
          </>
        )}

        <div style={{ marginTop: 10 }}>
          <div className="muted-sm" style={{ marginBottom: 4 }}>Modificadores não-destrutivos:</div>
          <div className="btn-grid-2">
            <button
              className="btn btn-ghost btn-sm"
              onClick={() =>
                onAddModifier({
                  id: `mod-${Date.now().toString(36)}`,
                  type: 'mirror',
                  enabled: true,
                  axis: 'x',
                })
              }
            >
              + Espelho X
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() =>
                onAddModifier({
                  id: `mod-${Date.now().toString(36)}`,
                  type: 'subdivide',
                  enabled: true,
                  levels: 1,
                })
              }
            >
              + Subdividir
            </button>
          </div>

          {selectedObj.modifiers && selectedObj.modifiers.length > 0 && (
            <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
              {selectedObj.modifiers.map((mod) => (
                <div key={mod.id} className="field-row" style={{ fontSize: 12 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <input
                      type="checkbox"
                      checked={mod.enabled}
                      onChange={() => onToggleModifier(mod.id)}
                    />
                    {mod.type === 'mirror' ? `Espelho (${(mod.axis || 'x').toUpperCase()})` : `Subdividir (${mod.levels || 1}x)`}
                  </label>
                  <button
                    className="icon-btn"
                    title="Remover modificador"
                    onClick={() => onRemoveModifier(mod.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              <button className="btn btn-primary btn-sm" onClick={onApplyModifiers}>
                Aplicar Modificadores
              </button>
            </div>
          )}
        </div>
      </div>

      {/* PAINTING V2: Pintura UV com Camadas */}
      <div className="panel-section" data-testid="uv-layers-panel">
        <div className="panel-title">
          <Layers size={13} style={{ display: 'inline', marginRight: 5 }} />
          Textura UV & Camadas
        </div>

        {!selectedObj.uvPaint ? (
          <>
            <p className="muted-sm" style={{ marginBottom: 6 }}>
              Ative camadas de textura UV (256×256) com opacidade, visibilidade, reordenação e gradiente salvos no projeto.
            </p>
            <button className="btn btn-secondary btn-sm" style={{ width: '100%' }} onClick={onInitUVPaint}>
              <Plus size={13} /> Ativar Textura UV
            </button>
          </>
        ) : (
          <>
            <div className="btn-grid-2" style={{ marginBottom: 6 }}>
              <button className="btn btn-secondary btn-sm" onClick={onAddUVLayer}>
                + Camada
              </button>
              <button className="btn btn-ghost btn-sm" onClick={onStampUVBrush} title="Carimba pincelada UV no centro da camada ativa">
                <Sparkles size={12} /> Pintar UV
              </button>
            </div>
            <button
              className="btn btn-ghost btn-sm"
              style={{ width: '100%', marginBottom: 8 }}
              onClick={onFillUVGradient}
            >
              Aplicar Gradiente na Camada
            </button>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {selectedObj.uvPaint.layers.map((layer, idx) => {
                const active = layer.id === selectedObj.uvPaint?.activeLayerId;
                return (
                  <div
                    key={layer.id}
                    style={{
                      padding: 6,
                      borderRadius: 8,
                      background: active ? 'rgba(56, 189, 248, 0.14)' : 'rgba(15, 23, 42, 0.45)',
                      border: active ? '1px solid rgba(56, 189, 248, 0.5)' : '1px solid rgba(148, 163, 184, 0.16)',
                    }}
                  >
                    <div className="field-row" style={{ gap: 4 }}>
                      <button
                        className="icon-btn"
                        title={layer.visible ? 'Ocultar camada' : 'Mostrar camada'}
                        onClick={() => onToggleUVLayer(layer.id)}
                      >
                        {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                      </button>
                      <button
                        style={{
                          flex: 1,
                          textAlign: 'left',
                          background: 'none',
                          border: 'none',
                          color: 'inherit',
                          fontSize: 12,
                          fontWeight: active ? 600 : 400,
                          cursor: 'pointer',
                        }}
                        onClick={() => onSelectUVLayer(layer.id)}
                      >
                        {layer.name}
                      </button>
                      <button
                        className="icon-btn"
                        disabled={idx === selectedObj.uvPaint!.layers.length - 1}
                        title="Mover camada para cima"
                        onClick={() => onReorderUVLayer(idx, idx + 1)}
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        className="icon-btn"
                        disabled={idx === 0}
                        title="Mover camada para baixo"
                        onClick={() => onReorderUVLayer(idx, idx - 1)}
                      >
                        <ArrowDown size={11} />
                      </button>
                      {selectedObj.uvPaint!.layers.length > 1 && (
                        <button
                          className="icon-btn"
                          title="Excluir camada"
                          onClick={() => onDeleteUVLayer(layer.id)}
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                    <div className="field-row" style={{ marginTop: 4, fontSize: 11 }}>
                      <span>Opacidade {Math.round(layer.opacity * 100)}%</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={layer.opacity}
                        style={{ width: 95 }}
                        onChange={(e) => onOpacityUVLayer(layer.id, Number(e.target.value))}
                      />
                    </div>
                    {idx > 0 && (
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ width: '100%', marginTop: 4, fontSize: 11, padding: '2px 6px' }}
                        onClick={() => onMergeUVLayerDown(idx)}
                      >
                        Mesclar para baixo
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </>
  );
};
