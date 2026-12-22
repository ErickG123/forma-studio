import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Box,
  FolderOpen,
  User,
  Images,
  Trophy,
  Settings,
  Info,
  RotateCcw,
  ChevronLeft,
  Zap,
  Search,
  Plus,
  KeyRound,
  GraduationCap,
  Wifi,
  WifiOff,
  Sparkles,
} from 'lucide-react';
import { DEFAULT_SCENE, uiAudio } from '@engine';
import { projectsApi, type ProjectData } from '@features/projects';
import { roomsApi, type RoomSummary } from '@features/rooms';
import { profileApi, type PlayerProgression } from '@features/profile';
import { useApp } from '@app/providers/AppProvider';
import { MainMenuScene3D } from '../components/MainMenuScene3D';
import {
  CreditsModal,
  JoinByCodeModal,
  MyProjectsModal,
  QuickCreateRoomModal,
} from '../components/MainMenuModals';

interface MenuItem {
  id: string;
  label: string;
  sublabel?: string;
  primary?: boolean;
  icon: React.ComponentType<{ size?: number }>;
  action: () => void;
}

export const MainMenuPage: React.FC = () => {
  const {
    user,
    serverOnline,
    navigate,
    openProjectInEditor,
    openCharacterCustomizer,
    openRoom,
    notify,
  } = useApp();

  const [submenu, setSubmenu] = useState<'root' | 'play'>('root');
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [myProjects, setMyProjects] = useState<ProjectData[]>([]);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [progression, setProgression] = useState<PlayerProgression | null>(null);

  const [showProjects, setShowProjects] = useState(false);
  const [showJoinCode, setShowJoinCode] = useState(false);
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [showCredits, setShowCredits] = useState(false);

  const loadMenuData = async () => {
    if (!serverOnline) return;
    const [pRes, rRes, profRes] = await Promise.all([
      projectsApi.listMine().catch(() => ({ projects: [] })),
      roomsApi.list().catch(() => ({ rooms: [] })),
      profileApi.getProfile().catch(() => null),
    ]);
    setMyProjects(pRes.projects);
    setRooms(rRes.rooms);
    if (profRes?.progression) setProgression(profRes.progression);
  };

  useEffect(() => {
    void loadMenuData();
  }, [serverOnline]);

  const handleQuickPlay = () => {
    const openPublic = rooms.find(
      (r) => r.type !== 'private' && r.status !== 'closed' && r.onlineCount < r.maxParticipants
    );
    if (openPublic) {
      uiAudio.playConfirm();
      openRoom(openPublic.id);
    } else {
      notify('Nenhuma sala pública disponível no momento. Crie uma nova sala!', 'info');
      setShowCreateRoom(true);
    }
  };

  const latestProject = myProjects[0] || null;

  const items: MenuItem[] = useMemo(() => {
    if (submenu === 'play') {
      return [
        {
          id: 'quick-play',
          label: 'Partida Rápida',
          sublabel: 'Entrar em uma sala pública com vagas',
          primary: true,
          icon: Zap,
          action: handleQuickPlay,
        },
        {
          id: 'find-room',
          label: 'Encontrar Sala & Lobby 3D',
          sublabel: `${rooms.filter((r) => r.status !== 'closed').length} sala(s) disponível(is)`,
          icon: Search,
          action: () => navigate('rooms'),
        },
        {
          id: 'create-room',
          label: 'Criar Sala',
          sublabel: 'Pública, privada ou competição',
          icon: Plus,
          action: () => setShowCreateRoom(true),
        },
        {
          id: 'join-code',
          label: 'Entrar por Código',
          sublabel: 'Usar convite de amigos',
          icon: KeyRound,
          action: () => setShowJoinCode(true),
        },
        {
          id: 'competitions',
          label: 'Competições & Desafios',
          sublabel: 'Show de Talentos e temporada',
          icon: Trophy,
          action: () => navigate('rooms'),
        },
        {
          id: 'training',
          label: 'Treinamento & Tutorial',
          sublabel: 'Praticar escultura e pintura',
          icon: GraduationCap,
          action: () => openProjectInEditor(null, DEFAULT_SCENE),
        },
        {
          id: 'back',
          label: 'Voltar',
          icon: ChevronLeft,
          action: () => {
            uiAudio.playBack();
            setSubmenu('root');
            setFocusedIdx(0);
          },
        },
      ];
    }

    const rootList: MenuItem[] = [];
    if (latestProject) {
      rootList.push({
        id: 'continue',
        label: 'Continuar',
        sublabel: latestProject.title,
        icon: RotateCcw,
        action: () => openProjectInEditor(latestProject),
      });
    }
    rootList.push(
      {
        id: 'play',
        label: 'Jogar',
        sublabel: 'Salas multiplayer, lobby 3D e desafios',
        primary: true,
        icon: Play,
        action: () => {
          setSubmenu('play');
          setFocusedIdx(0);
        },
      },
      {
        id: 'free-mode',
        label: 'Modelagem Livre',
        sublabel: 'Estúdio 3D sem cronômetro',
        icon: Box,
        action: () => openProjectInEditor(null, DEFAULT_SCENE),
      },
      {
        id: 'projects',
        label: 'Meus Projetos',
        sublabel: myProjects.length > 0 ? `${myProjects.length} salvo(s)` : 'Abrir ou criar projetos',
        icon: FolderOpen,
        action: () => setShowProjects(true),
      },
      {
        id: 'character',
        label: 'Meu Personagem',
        sublabel: 'Modelar e personalizar avatar 3D',
        icon: User,
        action: () => openCharacterCustomizer(),
      },
      {
        id: 'gallery',
        label: 'Galeria',
        icon: Images,
        action: () => navigate('gallery'),
      },
      {
        id: 'rankings',
        label: 'Rankings',
        icon: Trophy,
        action: () => navigate('rankings'),
      },
      {
        id: 'settings',
        label: 'Configurações',
        icon: Settings,
        action: () => navigate('settings'),
      },
      {
        id: 'credits',
        label: 'Créditos',
        icon: Info,
        action: () => setShowCredits(true),
      }
    );
    return rootList;
  }, [submenu, latestProject, myProjects.length, rooms]);

  // Navegação por teclado (Setas, Enter, Escape)
  useEffect(() => {
    const anyModal = showProjects || showJoinCode || showCreateRoom || showCredits;
    const onKeyDown = (e: KeyboardEvent) => {
      if (anyModal) {
        if (e.key === 'Escape') {
          setShowProjects(false);
          setShowJoinCode(false);
          setShowCreateRoom(false);
          setShowCredits(false);
          uiAudio.playBack();
        }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedIdx((i) => (i + 1) % items.length);
        uiAudio.playHover();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedIdx((i) => (i - 1 + items.length) % items.length);
        uiAudio.playHover();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        uiAudio.playConfirm();
        items[focusedIdx]?.action();
      } else if (e.key === 'Escape' && submenu === 'play') {
        e.preventDefault();
        uiAudio.playBack();
        setSubmenu('root');
        setFocusedIdx(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [items, focusedIdx, submenu, showProjects, showJoinCode, showCreateRoom, showCredits]);

  return (
    <div className="game-menu-screen">
      {/* Cenário 3D em tempo real no fundo (Ateliê + Personagem do jogador) */}
      <MainMenuScene3D
        avatarScene={user?.avatarScene || null}
        avatarColor={user?.avatarColor || '#38bdf8'}
        focusIndex={focusedIdx}
      />
      <div className="menu-scrim" aria-hidden="true" />

      {/* Área Superior: Perfil, Nível e Atalho do Personagem */}
      <header className="menu-top-bar">
        <div className="menu-brand-mini">
          <Sparkles size={15} className="text-accent" />
          <span>ATELIÊ CRIATIVO 3D</span>
        </div>

        {user && (
          <div className="row-gap-xs">
            <button
              className="menu-profile-chip"
              onClick={() => {
                uiAudio.playConfirm();
                navigate('profile');
              }}
            >
              <span className="avatar-dot" style={{ background: user.avatarColor }}>
                {user.initials}
              </span>
              <div className="menu-profile-meta">
                <strong>{user.displayName}</strong>
                <span>
                  {progression ? `${progression.levelName} · ${progression.xp} XP` : 'Perfil do Criador'}
                </span>
              </div>
            </button>
            <button
              className="btn btn-secondary btn-xs"
              onClick={() => {
                uiAudio.playConfirm();
                openCharacterCustomizer();
              }}
            >
              Personalizar Avatar
            </button>
          </div>
        )}
      </header>

      {/* Área Esquerda: Logo + Menu Vertical */}
      <aside className="menu-left-column">
        <div className="menu-logo-block">
          <div className="menu-logo-mark">
            <Box size={24} />
          </div>
          <div>
            <h1 className="menu-logo-title">
              FORMA <span>STUDIO</span>
            </h1>
            <p className="menu-logo-tagline">
              {submenu === 'play' ? 'Escolha como entrar na partida' : 'Modele, esculpa e compita em 3D'}
            </p>
          </div>
        </div>

        <nav className="menu-vertical-list" aria-label="Menu principal do jogo">
          {items.map((item, idx) => {
            const Icon = item.icon;
            const focused = focusedIdx === idx;
            return (
              <button
                key={item.id}
                className={`game-menu-btn ${item.primary ? 'is-primary' : ''} ${focused ? 'is-focused' : ''}`}
                onMouseEnter={() => {
                  if (focusedIdx !== idx) {
                    setFocusedIdx(idx);
                    uiAudio.playHover();
                  }
                }}
                onFocus={() => setFocusedIdx(idx)}
                onClick={() => {
                  uiAudio.playConfirm();
                  item.action();
                }}
              >
                <span className="game-menu-btn-icon">
                  <Icon size={18} />
                </span>
                <span className="game-menu-btn-text">
                  <strong>{item.label}</strong>
                  {item.sublabel && <small>{item.sublabel}</small>}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Área Inferior: Versão real, conexão real, copyright e créditos */}
      <footer className="menu-bottom-bar">
        <div className="row-gap-sm">
          <span className="menu-version-tag">Forma Studio v0.2.0</span>
          <span className={`ws-pill ${serverOnline ? 'ws-connected' : 'ws-disconnected'}`}>
            {serverOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
            {serverOnline ? 'Servidor Local Online' : 'Servidor Offline'}
          </span>
        </div>
        <div className="row-gap-sm muted-xs">
          <span>Use ↑ ↓ Enter Esc</span>
          <span>•</span>
          <span>© 2026 Forma Studio</span>
          <button className="btn btn-ghost btn-xs" onClick={() => setShowCredits(true)}>
            Créditos
          </button>
        </div>
      </footer>

      {/* Modais integrados ao menu */}
      {showProjects && (
        <MyProjectsModal
          projects={myProjects}
          onOpen={(p) => {
            setShowProjects(false);
            openProjectInEditor(p);
          }}
          onDuplicate={(id) =>
            void projectsApi.duplicate(id).then(() => {
              notify('Projeto duplicado!', 'success');
              void loadMenuData();
            })
          }
          onDelete={(id) =>
            void projectsApi.remove(id).then(() => {
              notify('Projeto excluído.', 'info');
              void loadMenuData();
            })
          }
          onCreateNew={() => {
            setShowProjects(false);
            openProjectInEditor(null, DEFAULT_SCENE);
          }}
          onClose={() => setShowProjects(false)}
        />
      )}

      {showJoinCode && (
        <JoinByCodeModal
          onJoin={(roomId, code) => {
            setShowJoinCode(false);
            openRoom(roomId, code || undefined);
          }}
          onClose={() => setShowJoinCode(false)}
        />
      )}

      {showCreateRoom && (
        <QuickCreateRoomModal
          onCreate={(payload) => {
            setShowCreateRoom(false);
            void roomsApi
              .create(payload)
              .then((res) => {
                notify(
                  res.room.code ? `Sala criada! Código: ${res.room.code}` : 'Sala criada!',
                  'success'
                );
                openRoom(res.room.id, res.room.code || undefined);
              })
              .catch((err) => notify(err instanceof Error ? err.message : 'Erro ao criar sala.', 'error'));
          }}
          onClose={() => setShowCreateRoom(false)}
        />
      )}

      {showCredits && <CreditsModal onClose={() => setShowCredits(false)} />}
    </div>
  );
};
