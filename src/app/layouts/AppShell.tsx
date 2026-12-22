import React, { useEffect, useState } from 'react';
import {
  Home,
  Box,
  Users,
  Images,
  Trophy,
  User,
  Settings,
  WifiOff,
  CheckCircle2,
  AlertTriangle,
  Info,
  X,
  Menu,
} from 'lucide-react';
import type { AppPage } from '@shared/types';
import { useApp } from '@app/providers/AppProvider';
import { PauseMenuModal } from './PauseMenuModal';

const NAV_ITEMS: Array<{ id: AppPage; pt: string; en: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: 'home', pt: 'Menu', en: 'Menu', icon: Home },
  { id: 'editor', pt: 'Editor 3D', en: '3D Studio', icon: Box },
  { id: 'rooms', pt: 'Salas & Lobby', en: 'Rooms & Lobby', icon: Users },
  { id: 'gallery', pt: 'Galeria', en: 'Gallery', icon: Images },
  { id: 'rankings', pt: 'Rankings', en: 'Rankings', icon: Trophy },
  { id: 'profile', pt: 'Perfil', en: 'Profile', icon: User },
  { id: 'settings', pt: 'Configurações', en: 'Settings', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { page, navigate, user, serverOnline, toasts, dismissToast, language } = useApp();
  const [pauseOpen, setPauseOpen] = useState(false);

  const isMainMenu = page === 'home';

  useEffect(() => {
    if (isMainMenu) {
      setPauseOpen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      // Se já houver outro modal aberto (ex: TalentShow/Podium/Preview), não abre pausa por cima
      if (!pauseOpen && document.querySelector('.modal-backdrop')) return;
      setPauseOpen((v) => !v);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMainMenu, pauseOpen]);

  return (
    <div className={`app-shell ${isMainMenu ? 'shell-fullscreen' : ''}`}>
      {!isMainMenu && (
        <header className="topbar">
          <div className="row-gap-xs">
            <button
              className="icon-btn"
              onClick={() => setPauseOpen(true)}
              title="Menu de Pausa (Esc)"
              aria-label="Abrir Menu de Pausa"
            >
              <Menu size={18} />
            </button>
            <button className="brand-btn" onClick={() => navigate('home')}>
              <span className="brand-mark">
                <Box size={18} />
              </span>
              <span className="brand-name">
                Forma <span className="brand-accent">Studio</span>
              </span>
            </button>
          </div>

          <nav className="topnav" aria-label="Navegação principal">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  className={`nav-link ${active ? 'active' : ''}`}
                  onClick={() => navigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon size={16} />
                  <span>{language === 'en' ? item.en : item.pt}</span>
                </button>
              );
            })}
          </nav>

          <div className="topbar-right">
            {user && (
              <button className="user-pill" onClick={() => navigate('profile')} title="Abrir perfil">
                <span className="avatar-dot" style={{ background: user.avatarColor }}>
                  {user.initials}
                </span>
                <span className="user-pill-name">{user.displayName}</span>
              </button>
            )}
          </div>
        </header>
      )}

      {!isMainMenu && !serverOnline && (
        <div className="offline-banner" role="alert">
          <WifiOff size={16} />
          <span>
            Servidor desconectado. Recursos multiplayer, galeria e salvamento na nuvem local requerem o backend em execução (<code>npm run server</code>). O editor 3D continua funcionando localmente.
          </span>
        </div>
      )}

      <main className={`main-content ${page === 'editor' ? 'main-editor' : ''} ${isMainMenu ? 'main-fullscreen' : ''}`}>
        {children}
      </main>

      {pauseOpen && !isMainMenu && <PauseMenuModal onResume={() => setPauseOpen(false)} />}

      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            {t.kind === 'success' && <CheckCircle2 size={16} />}
            {t.kind === 'error' && <AlertTriangle size={16} />}
            {t.kind === 'warning' && <AlertTriangle size={16} />}
            {t.kind === 'info' && <Info size={16} />}
            <span>{t.text}</span>
            <button className="icon-btn" onClick={() => dismissToast(t.id)} aria-label="Fechar aviso">
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
