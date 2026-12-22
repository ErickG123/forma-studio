import React, { useState } from 'react';
import {
  Box,
  Circle,
  Cylinder,
  Cone,
  Square,
  Torus,
  FolderPlus,
  UserPlus,
  Layers,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Copy,
  Trash2,
} from 'lucide-react';
import type { PrimitiveType, SceneObjectData } from '@shared/types';
import type { createCharacterPreset } from '../presets/characterParts';

interface EditorLeftPanelProps {
  objects: SceneObjectData[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAddPrimitive: (type: PrimitiveType) => void;
  onAddCharacterPart: (preset: Parameters<typeof createCharacterPreset>[0]) => void;
  onRenameObject: (id: string, name: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleLocked: (id: string) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
}

export const EditorLeftPanel: React.FC<EditorLeftPanelProps> = ({
  objects,
  selectedId,
  onSelect,
  onAddPrimitive,
  onAddCharacterPart,
  onRenameObject,
  onToggleVisible,
  onToggleLocked,
  onDuplicateSelected,
  onDeleteSelected,
}) => {
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const hasSelected = objects.some((o) => o.id === selectedId);

  return (
    <aside className="editor-panel editor-left">
      <div className="panel-section">
        <div className="panel-title">Primitivas</div>
        <div className="primitive-grid">
          <button className="prim-btn" onClick={() => onAddPrimitive('box')}>
            <Box size={16} /> Cubo
          </button>
          <button className="prim-btn" onClick={() => onAddPrimitive('sphere')}>
            <Circle size={16} /> Esfera
          </button>
          <button className="prim-btn" onClick={() => onAddPrimitive('cylinder')}>
            <Cylinder size={16} /> Cilindro
          </button>
          <button className="prim-btn" onClick={() => onAddPrimitive('cone')}>
            <Cone size={16} /> Cone
          </button>
          <button className="prim-btn" onClick={() => onAddPrimitive('capsule')}>
            <Circle size={15} /> Cápsula
          </button>
          <button className="prim-btn" onClick={() => onAddPrimitive('plane')}>
            <Square size={16} /> Plano
          </button>
          <button className="prim-btn" onClick={() => onAddPrimitive('torus')}>
            <Torus size={16} /> Torus
          </button>
          <button className="prim-btn" onClick={() => onAddPrimitive('group')}>
            <FolderPlus size={16} /> Grupo
          </button>
        </div>
      </div>

      <div className="panel-section">
        <div className="panel-title">
          <UserPlus size={14} /> Peças de Personagem
        </div>
        <div className="primitive-grid">
          <button
            className="prim-btn"
            onClick={() => onAddCharacterPart('base_character')}
          >
            <UserPlus size={14} /> Humanoide
          </button>
          <button className="prim-btn" onClick={() => onAddCharacterPart('chibi')}>
            Chibi
          </button>
          <button className="prim-btn" onClick={() => onAddCharacterPart('mascot')}>
            Mascote
          </button>
          <button className="prim-btn" onClick={() => onAddCharacterPart('quadruped')}>
            Quadrúpede
          </button>
          <button className="prim-btn" onClick={() => onAddCharacterPart('head')}>
            Cabeça
          </button>
          <button className="prim-btn" onClick={() => onAddCharacterPart('torso')}>
            Tronco
          </button>
          <button className="prim-btn" onClick={() => onAddCharacterPart('arm')}>
            Braço
          </button>
          <button className="prim-btn" onClick={() => onAddCharacterPart('leg')}>
            Perna
          </button>
          <button className="prim-btn" onClick={() => onAddCharacterPart('eyes')}>
            Olhos
          </button>
          <button className="prim-btn" onClick={() => onAddCharacterPart('hair')}>
            Cabelo
          </button>
          <button
            className="prim-btn"
            style={{ gridColumn: 'span 2' }}
            onClick={() => onAddCharacterPart('cape')}
          >
            Capa / Acessório
          </button>
        </div>
      </div>

      <div className="panel-section panel-grow">
        <div className="panel-title">
          <Layers size={14} /> Objetos ({objects.length})
        </div>
        {objects.length === 0 ? (
          <div className="empty-mini">Cena vazia. Adicione uma primitiva acima.</div>
        ) : (
          <div className="outliner-list">
            {objects.map((obj) => (
              <div
                key={obj.id}
                className={`outliner-item ${selectedId === obj.id ? 'selected' : ''}`}
                onClick={() => onSelect(obj.id)}
              >
                {editingNameId === obj.id ? (
                  <input
                    className="inline-rename"
                    autoFocus
                    value={obj.name}
                    onChange={(e) => onRenameObject(obj.id, e.target.value)}
                    onBlur={() => setEditingNameId(null)}
                    onKeyDown={(e) => e.key === 'Enter' && setEditingNameId(null)}
                  />
                ) : (
                  <span className="outliner-name" onDoubleClick={() => setEditingNameId(obj.id)}>
                    {obj.name}
                  </span>
                )}
                <div className="outliner-actions" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="mini-btn"
                    title={obj.visible ? 'Ocultar' : 'Mostrar'}
                    onClick={() => onToggleVisible(obj.id)}
                  >
                    {obj.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                  <button
                    className="mini-btn"
                    title={obj.locked ? 'Desbloquear' : 'Bloquear'}
                    onClick={() => onToggleLocked(obj.id)}
                  >
                    {obj.locked ? <Lock size={13} /> : <Unlock size={13} />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {hasSelected && (
          <div className="row-gap-xs" style={{ marginTop: 8 }}>
            <button className="btn btn-ghost btn-xs flex-1" onClick={onDuplicateSelected} title="Ctrl+D">
              <Copy size={13} /> Duplicar
            </button>
            <button className="btn btn-danger-ghost btn-xs flex-1" onClick={onDeleteSelected} title="Delete">
              <Trash2 size={13} /> Excluir
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
