import React from 'react';
import { Download, Send } from 'lucide-react';
import type { SceneData } from '@shared/types';
import type { ProjectVersion } from '@features/projects';

interface VersionsModalProps {
  versions: ProjectVersion[];
  onSaveVersion: () => void;
  onRestore: (scene: SceneData, label: string) => void;
  onClose: () => void;
}

export const VersionsModal: React.FC<VersionsModalProps> = ({
  versions,
  onSaveVersion,
  onRestore,
  onClose,
}) => (
  <div className="modal-backdrop" role="dialog" aria-modal="true">
    <div className="modal-card">
      <div className="modal-header">
        <h3>Versões do Projeto</h3>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>
          Fechar
        </button>
      </div>
      <button className="btn btn-primary btn-sm" style={{ marginBottom: 12 }} onClick={onSaveVersion}>
        Salvar ponto de versão atual
      </button>
      {versions.length === 0 ? (
        <p className="muted-sm">Nenhuma versão registrada ainda. Salve o projeto primeiro.</p>
      ) : (
        <div className="stack-xs">
          {versions.map((v) => (
            <div key={v.id} className="list-row">
              <div>
                <strong>{v.label}</strong>
                <div className="muted-xs">{new Date(v.createdAt).toLocaleString('pt-BR')}</div>
              </div>
              <button className="btn btn-ghost btn-xs" onClick={() => onRestore(v.scene, v.label)}>
                Restaurar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  </div>
);

interface SnapshotModalProps {
  dataUrl: string;
  projectTitle: string;
  onClose: () => void;
}

export const SnapshotModal: React.FC<SnapshotModalProps> = ({ dataUrl, projectTitle, onClose }) => (
  <div className="modal-backdrop" role="dialog" aria-modal="true">
    <div className="modal-card">
      <div className="modal-header">
        <h3>Captura de Apresentação</h3>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>
          Fechar
        </button>
      </div>
      <img src={dataUrl} alt="Captura da viewport 3D" className="snapshot-img" />
      <div className="modal-footer">
        <a className="btn btn-primary btn-sm" href={dataUrl} download={`${projectTitle || 'captura'}.png`}>
          <Download size={14} /> Baixar PNG
        </a>
      </div>
    </div>
  </div>
);

interface SubmitCompetitionModalProps {
  title: string;
  description: string;
  acceptedRules: boolean;
  onTitleChange: (v: string) => void;
  onDescriptionChange: (v: string) => void;
  onAcceptedRulesChange: (v: boolean) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export const SubmitCompetitionModal: React.FC<SubmitCompetitionModalProps> = ({
  title,
  description,
  acceptedRules,
  onTitleChange,
  onDescriptionChange,
  onAcceptedRulesChange,
  onConfirm,
  onClose,
}) => (
  <div className="modal-backdrop" role="dialog" aria-modal="true">
    <div className="modal-card">
      <div className="modal-header">
        <h3>Enviar criação para o desafio</h3>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>
          Cancelar
        </button>
      </div>
      <div className="stack-sm">
        <label className="stack-xs">
          <span>Título da criação</span>
          <input className="input" value={title} onChange={(e) => onTitleChange(e.target.value)} />
        </label>
        <label className="stack-xs">
          <span>Descrição curta</span>
          <textarea
            className="textarea"
            rows={3}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="Conte sua ideia e como modelou..."
          />
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={acceptedRules}
            onChange={(e) => onAcceptedRulesChange(e.target.checked)}
          />
          Confirmo que esta criação é original e aceito as regras do desafio.
        </label>
      </div>
      <div className="modal-footer">
        <button className="btn btn-primary" disabled={!acceptedRules} onClick={onConfirm}>
          <Send size={14} /> Confirmar envio final
        </button>
      </div>
    </div>
  </div>
);
