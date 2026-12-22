import React from 'react';
import { Play, Settings, Users, Home, AlertTriangle } from 'lucide-react';
import { uiAudio } from '@engine';
import { useApp } from '@app/providers/AppProvider';

interface PauseMenuModalProps {
  onResume: () => void;
}

export const PauseMenuModal: React.FC<PauseMenuModalProps> = ({ onResume }) => {
  const { page, navigate } = useApp();
  const isMultiplayer = page === 'rooms';

  const goTo = (target: Parameters<typeof navigate>[0]) => {
    uiAudio.playConfirm();
    onResume();
    navigate(target);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Menu de Pausa">
      <div className="modal-card" style={{ maxWidth: 400 }}>
        <div className="modal-header">
          <h3>Menu de Pausa</h3>
          <span className="muted-xs">Esc para continuar</span>
        </div>

        {isMultiplayer && (
          <div className="info-box" style={{ marginBottom: 12 }}>
            <AlertTriangle size={15} />
            <span>Em partidas multiplayer, abrir o menu não pausa o cronômetro nem a sessão dos outros jogadores.</span>
          </div>
        )}

        <div className="stack-xs">
          <button
            className="btn btn-primary"
            onClick={() => {
              uiAudio.playConfirm();
              onResume();
            }}
          >
            <Play size={15} /> Continuar
          </button>
          <button className="btn btn-secondary" onClick={() => goTo('settings')}>
            <Settings size={15} /> Configurações & Controles
          </button>
          {page !== 'rooms' && (
            <button className="btn btn-secondary" onClick={() => goTo('rooms')}>
              <Users size={15} /> Salas & Lobby 3D
            </button>
          )}
          <button className="btn btn-danger-ghost" onClick={() => goTo('home')}>
            <Home size={15} /> Retornar ao Menu Principal
          </button>
        </div>
      </div>
    </div>
  );
};
