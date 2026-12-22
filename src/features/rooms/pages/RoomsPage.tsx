import React, { useEffect, useRef, useState } from 'react';
import { Trophy, Wifi, WifiOff, LogOut, Share2, Play, Square } from 'lucide-react';
import type { SceneData } from '@shared/types';
import { DEFAULT_MATERIAL } from '@shared/types';
import { reportContent } from '@shared/lib/http/httpClient';
import {
  competitionsApi,
  CompetitionsPanel,
  CreateCompetitionModal,
  type CompetitionData,
} from '@features/competitions';
import { EditorPage } from '@features/editor';
import { RoomPrepLobby3D } from '@features/lobby';
import { ModelPreviewModal, TalentShowModal } from '@features/presentations';
import { ResultsPodiumModal } from '@features/results';
import { useApp } from '@app/providers/AppProvider';
import { roomsApi } from '../api/rooms.api';
import { RoomRealtimeAdapter, type WsConnectionState } from '../api/rooms.realtime';
import type { ChatMessage, RoomDetail, RoomParticipant, RoomSummary, SocialReaction } from '../model/room.model';
import { RoomLobbyView } from '../components/RoomLobbyView';
import { RoomParticipantsPanel } from '../components/RoomParticipantsPanel';
import { RoomChatPanel } from '../components/RoomChatPanel';

export const RoomsPage: React.FC = () => {
  const {
    user,
    serverOnline,
    notify,
    activeRoomId,
    activeRoomCode,
    openRoom,
    setPendingCompetitionId,
    navigate,
  } = useApp();

  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomDetail, setRoomDetail] = useState<RoomDetail | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reactions, setReactions] = useState<SocialReaction[]>([]);
  const [competitions, setCompetitions] = useState<CompetitionData[]>([]);
  const [wsState, setWsState] = useState<WsConnectionState>('disconnected');
  const [myStatus, setMyStatus] = useState<'online' | 'modelando' | 'pronto'>('online');
  const [mutedIds, setMutedIds] = useState<string[]>([]);
  const [nowMs, setNowMs] = useState(Date.now());
  const [showCreateComp, setShowCreateComp] = useState(false);
  const [talentShowComp, setTalentShowComp] = useState<CompetitionData | null>(null);
  const [podiumComp, setPodiumComp] = useState<CompetitionData | null>(null);
  const [previewScene, setPreviewScene] = useState<{ title: string; subtitle: string; scene: SceneData } | null>(null);

  // Estado do Lobby de Preparação 3D (rascunho, teste local, editor embutido)
  const [prepEditorMode, setPrepEditorMode] = useState<'none' | 'avatar' | 'training'>('none');
  const [avatarDraft, setAvatarDraft] = useState<SceneData | null>(null);
  const [testingDraft, setTestingDraft] = useState<SceneData | null>(null);
  const [officialAvatarScene, setOfficialAvatarScene] = useState<SceneData | null>(null);

  const createTrainingSphereScene = (): SceneData => ({
    version: 1,
    backgroundColor: '#0f172a',
    lightingPreset: 'studio',
    objects: [
      {
        id: 'train-sphere',
        name: 'Esfera de Treinamento',
        type: 'sphere',
        position: [0, 0.8, 0],
        rotation: [0, 0, 0],
        scale: [1.3, 1.3, 1.3],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#38bdf8', roughness: 0.55, metalness: 0.1 },
      },
    ],
  });

  const createStarterAvatarScene = (): SceneData => ({
    version: 1,
    backgroundColor: '#0f172a',
    lightingPreset: 'studio',
    objects: [
      {
        id: 'av-torso',
        name: 'Tronco',
        type: 'capsule',
        position: [0, 0.9, 0],
        rotation: [0, 0, 0],
        scale: [0.85, 0.85, 0.65],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: user?.avatarColor || '#38bdf8' },
      },
      {
        id: 'av-head',
        name: 'Cabeça',
        type: 'sphere',
        position: [0, 1.75, 0],
        rotation: [0, 0, 0],
        scale: [0.62, 0.62, 0.62],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#fde68a' },
      },
    ],
  });

  const realtimeRef = useRef<RoomRealtimeAdapter | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadRooms = async () => {
    try {
      const res = await roomsApi.list();
      setRooms(res.rooms);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao listar salas.', 'error');
    }
  };

  useEffect(() => {
    if (serverOnline) void loadRooms();
  }, [serverOnline]);

  useEffect(() => {
    if (!activeRoomId || !serverOnline) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await roomsApi.getDetail(activeRoomId, activeRoomCode);
        if (cancelled) return;
        setRoomDetail(res.room);
        setMessages(res.room.messages || []);
        setParticipants(res.room.participants || []);
        setCompetitions(res.room.competitions || []);

        const adapter = new RoomRealtimeAdapter({
          onStateChange: (nextState) => {
            setWsState(nextState);
            // Ressincroniza estado oficial da sala/competições ao (re)conectar WS, evitando corrida HTTP vs WS
            if (nextState === 'connected' && !cancelled) {
              void roomsApi
                .getDetail(activeRoomId, activeRoomCode)
                .then((fresh) => {
                  if (cancelled) return;
                  setRoomDetail(fresh.room);
                  setCompetitions(fresh.room.competitions || []);
                })
                .catch(() => {});
            }
          },
          onPresence: setParticipants,
          onChat: (msg) => setMessages((prev) => [...prev.slice(-100), msg]),
          onReaction: (rx) => {
            setReactions((prev) => [...prev.slice(-8), rx]);
            setTimeout(() => setReactions((prev) => prev.filter((item) => item.id !== rx.id)), 3000);
          },
          onCompetitionUpdate: (comp) => {
            setCompetitions((prev) => {
              const exists = prev.some((c) => c.id === comp.id);
              return exists ? prev.map((c) => (c.id === comp.id ? comp : c)) : [comp, ...prev];
            });
          },
          onRoomFlags: (flags) => {
            setRoomDetail((prev) =>
              prev ? { ...prev, chatLocked: flags.chatLocked, status: flags.status || prev.status } : prev
            );
          },
          onError: (error) => notify(error, 'warning'),
          onKicked: (reason) => {
            notify(reason, 'error');
            setRoomDetail(null);
          },
        });
        realtimeRef.current = adapter;
        adapter.join(activeRoomId, activeRoomCode);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Não foi possível entrar na sala.', 'error');
      }
    })();

    return () => {
      cancelled = true;
      realtimeRef.current?.disconnect();
      realtimeRef.current = null;
    };
  }, [activeRoomId, activeRoomCode, serverOnline, notify]);

  const handleCopyInvite = async () => {
    if (!roomDetail) return;
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomDetail.id);
    if (roomDetail.code) url.searchParams.set('code', roomDetail.code);
    else url.searchParams.delete('code');
    try {
      await navigator.clipboard.writeText(url.toString());
      notify('Link de convite copiado para a área de transferência!', 'success');
    } catch {
      notify(`Convite: ${url.toString()}`, 'info');
    }
  };

  if (!roomDetail) {
    return (
      <RoomLobbyView
        rooms={rooms}
        currentUserId={user?.id}
        onEnterRoom={(id, code) => openRoom(id, code)}
        onOpenGallery={() => navigate('gallery')}
        onCreateRoom={async (payload) => {
          if (payload.name.trim().length < 2) {
            notify('Informe um nome para a sala.', 'warning');
            return;
          }
          try {
            const res = await roomsApi.create(payload);
            notify(
              res.room.code ? `Sala privada criada! Código: ${res.room.code}` : 'Sala criada com sucesso!',
              'success'
            );
            await loadRooms();
            openRoom(res.room.id, res.room.code || undefined);
          } catch (err) {
            notify(err instanceof Error ? err.message : 'Erro ao criar sala.', 'error');
          }
        }}
      />
    );
  }

  const isHost = Boolean(user && roomDetail.hostId === user.id);

  const openPrepEditor = (mode: 'avatar' | 'training') => {
    setPrepEditorMode(mode);
    // Entrar em edição revoga "pronto" automaticamente e sinaliza "modelando"
    setMyStatus('modelando');
    realtimeRef.current?.sendStatus('modelando');
  };

  const applyAvatarToRoom = async (scene: SceneData | null, saveToProfile = false) => {
    try {
      await roomsApi.applyAvatar(roomDetail.id, { scene, saveToProfile });
      setOfficialAvatarScene(scene);
      setTestingDraft(null);
      setPrepEditorMode('none');
      setMyStatus('online');
      realtimeRef.current?.sendStatus('online');
      notify(
        scene
          ? saveToProfile
            ? 'Avatar aplicado na sala e salvo no seu perfil!'
            : 'Avatar aplicado! Todos na sala agora veem seu personagem.'
          : 'Avatar padrão restaurado.',
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao aplicar avatar.', 'error');
    }
  };

  if (prepEditorMode !== 'none') {
    const initialScene =
      prepEditorMode === 'training'
        ? createTrainingSphereScene()
        : avatarDraft || officialAvatarScene || user?.avatarScene || createStarterAvatarScene();

    return (
      <div className="main-editor">
        <EditorPage
          preparation={{
            initialScene,
            label: prepEditorMode === 'training' ? 'Estação de Treinamento' : 'Editor de Avatar',
            isTrainingStation: prepEditorMode === 'training',
            onResetTraining: createTrainingSphereScene,
            onTestInLobby: (draft) => {
              setAvatarDraft(draft);
              setTestingDraft(draft);
              setPrepEditorMode('none');
              setMyStatus('online');
              realtimeRef.current?.sendStatus('online');
              notify('Modo Teste Local ativo! Caminhe pelo cenário e clique em "Usar como Avatar" quando gostar.', 'info');
            },
            onApplyAsAvatar: (draft, saveProfile) => {
              setAvatarDraft(draft);
              void applyAvatarToRoom(draft, saveProfile);
            },
            onBackToLobby: (draft) => {
              if (prepEditorMode === 'avatar') setAvatarDraft(draft);
              setPrepEditorMode('none');
              setMyStatus('online');
              realtimeRef.current?.sendStatus('online');
            },
          }}
        />
      </div>
    );
  }

  const displayedLocalAvatar = testingDraft || officialAvatarScene || user?.avatarScene || null;

  return (
    <div className="page-container">
      <div className="room-header-bar">
        <div>
          <div className="row-gap-sm">
            <h2>{roomDetail.name}</h2>
            <span className={`ws-pill ws-${wsState}`}>
              {wsState === 'connected' ? <Wifi size={12} /> : <WifiOff size={12} />}
              {wsState === 'connected' ? 'Conectado' : wsState === 'reconnecting' ? 'Reconectando...' : 'Conectando...'}
            </span>
            <span
              className={`pill-phase phase-${roomDetail.status === 'in_progress' ? 'criacao' : roomDetail.status === 'closed' ? 'encerrada' : 'aguardando'}`}
            >
              {roomDetail.status === 'in_progress'
                ? 'Em andamento'
                : roomDetail.status === 'closed'
                  ? 'Encerrada'
                  : 'Aguardando jogadores'}
            </span>
            {roomDetail.code && <span className="pill-sample">Código: {roomDetail.code}</span>}
          </div>
          <p className="muted-sm">{roomDetail.description}</p>
        </div>

        <div className="row-gap-xs" style={{ flexWrap: 'wrap' }}>
          <button className="btn btn-secondary btn-sm" onClick={() => void handleCopyInvite()}>
            <Share2 size={14} /> Copiar Convite
          </button>
          {isHost && roomDetail.type === 'private' && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() =>
                void roomsApi
                  .rotateCode(roomDetail.id)
                  .then((res) => {
                    setRoomDetail((prev) => (prev ? { ...prev, code: res.code } : prev));
                    notify(`Novo código de convite gerado: ${res.code}`, 'info');
                  })
                  .catch((err) => notify(String(err), 'error'))
              }
            >
              Revogar Código
            </button>
          )}
          {isHost && roomDetail.status === 'waiting' && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() =>
                void roomsApi
                  .start(roomDetail.id)
                  .then((res) => setRoomDetail((prev) => (prev ? { ...prev, status: res.room.status } : prev)))
                  .catch((err) => notify(String(err), 'error'))
              }
            >
              <Play size={14} /> Iniciar Partida
            </button>
          )}
          {isHost && roomDetail.status !== 'closed' && (
            <button
              className="btn btn-danger-ghost btn-sm"
              onClick={() =>
                void roomsApi
                  .close(roomDetail.id)
                  .then((res) => setRoomDetail((prev) => (prev ? { ...prev, status: res.room.status } : prev)))
                  .catch((err) => notify(String(err), 'error'))
              }
            >
              <Square size={13} /> Encerrar Sala
            </button>
          )}
          <button className="btn btn-secondary btn-sm" onClick={() => setShowCreateComp(true)}>
            <Trophy size={14} /> Novo Desafio
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              realtimeRef.current?.disconnect();
              setRoomDetail(null);
              void loadRooms();
            }}
          >
            <LogOut size={14} /> Sair
          </button>
        </div>
      </div>

      {roomDetail.status !== 'closed' && user && (
        <div style={{ marginBottom: 16 }}>
          <RoomPrepLobby3D
            currentUserId={user.id}
            currentUserName={user.displayName}
            currentUserColor={user.avatarColor}
            participants={participants}
            localAvatarScene={displayedLocalAvatar}
            isTestingDraft={Boolean(testingDraft)}
            onMove={(x, y, z, rotY) => realtimeRef.current?.sendRoomMove(x, y, z, rotY)}
            onOpenAvatarEditor={() => openPrepEditor('avatar')}
            onOpenTrainingStation={() => openPrepEditor('training')}
            onApplyDraftAsAvatar={(saveProfile) => {
              if (testingDraft) void applyAvatarToRoom(testingDraft, saveProfile);
            }}
            onRestoreDefaultAvatar={() => {
              setTestingDraft(null);
              void applyAvatarToRoom(null, false);
            }}
          />
        </div>
      )}

      <div className="room-grid">
        <RoomParticipantsPanel
          participants={participants}
          maxParticipants={roomDetail.maxParticipants}
          hostId={roomDetail.hostId}
          currentUserId={user?.id}
          isHost={isHost}
          myStatus={myStatus}
          mutedIds={mutedIds}
          onStatusChange={(st) => {
            setMyStatus(st);
            realtimeRef.current?.sendStatus(st);
          }}
          onToggleMute={(uid) =>
            setMutedIds((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]))
          }
          onReportUser={(uid) =>
            void reportContent({ targetType: 'user', targetId: uid, reason: 'Reportado na sala' }).then(() =>
              notify('Denúncia enviada.', 'info')
            )
          }
          onKickUser={(uid) => realtimeRef.current?.kickUser(uid)}
        />

        <CompetitionsPanel
          competitions={competitions}
          isHost={isHost}
          nowMs={nowMs}
          onOpenEditorForSubmit={(compId) => {
            setPendingCompetitionId(compId);
            navigate('editor');
          }}
          onOpenTalentShow={setTalentShowComp}
          onOpenPodium={setPodiumComp}
          onAdvancePhase={(compId) =>
            void competitionsApi
              .advance(compId)
              .then((res) => setCompetitions((prev) => prev.map((c) => (c.id === compId ? res.competition : c))))
              .catch((err) => notify(String(err), 'error'))
          }
          onPreviewSubmission={(title, subtitle, scene) => setPreviewScene({ title, subtitle, scene })}
        />

        <RoomChatPanel
          messages={messages}
          reactions={reactions}
          mutedIds={mutedIds}
          chatLocked={roomDetail.chatLocked}
          isHost={isHost}
          onSendChat={(text) => realtimeRef.current?.sendChat(text)}
          onSendReaction={(emoji) => realtimeRef.current?.sendReaction(emoji)}
          onToggleLock={() => realtimeRef.current?.lockChat(!roomDetail.chatLocked)}
        />
      </div>

      {showCreateComp && (
        <CreateCompetitionModal
          roomId={roomDetail.id}
          maxParticipants={roomDetail.maxParticipants}
          onCreated={(comp) =>
            setCompetitions((prev) =>
              prev.some((c) => c.id === comp.id) ? prev.map((c) => (c.id === comp.id ? comp : c)) : [comp, ...prev]
            )
          }
          onNotify={notify}
          onClose={() => setShowCreateComp(false)}
        />
      )}

      {previewScene && (
        <ModelPreviewModal
          title={previewScene.title}
          subtitle={previewScene.subtitle}
          scene={previewScene.scene}
          onClose={() => setPreviewScene(null)}
        />
      )}

      {talentShowComp && (
        <TalentShowModal
          competition={competitions.find((c) => c.id === talentShowComp.id) || talentShowComp}
          onVote={async (payload) => {
            try {
              const res = await competitionsApi.vote(talentShowComp.id, payload);
              setCompetitions((prev) => prev.map((c) => (c.id === talentShowComp.id ? res.competition : c)));
              notify('Avaliação registrada com sucesso!', 'success');
            } catch (err) {
              notify(err instanceof Error ? err.message : 'Erro ao votar.', 'error');
            }
          }}
          onClose={() => setTalentShowComp(null)}
        />
      )}

      {podiumComp && <ResultsPodiumModal competition={podiumComp} onClose={() => setPodiumComp(null)} />}
    </div>
  );
};
