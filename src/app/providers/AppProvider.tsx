import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AppLanguage, AppPage, SceneData, ToastMessage } from '@shared/types';
import { profileApi, type UserProfile } from '@features/profile';
import type { ProjectData } from '@features/projects';
import { publishHarnessState } from '../../testing/harness/gameTestHarness';

interface AppContextValue {
  user: UserProfile | null;
  setUser: (u: UserProfile) => void;
  serverOnline: boolean;
  sessionLoading: boolean;
  page: AppPage;
  navigate: (p: AppPage) => void;
  toasts: ToastMessage[];
  notify: (text: string, kind?: ToastMessage['kind']) => void;
  dismissToast: (id: string) => void;
  activeProject: ProjectData | null;
  openProjectInEditor: (project: ProjectData | null, sceneOverride?: SceneData) => void;
  avatarCustomizerActive: boolean;
  openCharacterCustomizer: () => void;
  closeCharacterCustomizer: () => void;
  activeRoomId: string | null;
  openRoom: (roomId: string, code?: string) => void;
  activeRoomCode?: string;
  pendingCompetitionId: string | null;
  setPendingCompetitionId: (id: string | null) => void;
  autosaveEnabled: boolean;
  setAutosaveEnabled: (v: boolean) => void;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  editorInitialScene: SceneData | null;
  clearEditorInitialScene: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [serverOnline, setServerOnline] = useState(true);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [page, setPage] = useState<AppPage>('home');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [activeProject, setActiveProject] = useState<ProjectData | null>(null);
  const [editorInitialScene, setEditorInitialScene] = useState<SceneData | null>(null);
  const [avatarCustomizerActive, setAvatarCustomizerActive] = useState(false);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoomCode, setActiveRoomCode] = useState<string | undefined>(undefined);
  const [pendingCompetitionId, setPendingCompetitionId] = useState<string | null>(null);
  const [autosaveEnabled, setAutosaveEnabled] = useState(true);
  const [highContrast, setHighContrast] = useState(false);
  const [language, setLanguage] = useState<AppLanguage>('pt-BR');

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, kind: ToastMessage['kind'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-4), { id, kind, text }]);
      setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await profileApi.ensureSession();
        if (!cancelled) {
          setUser(res.user);
          setServerOnline(true);
          const params = new URLSearchParams(window.location.search);
          const invitedRoom = params.get('room');
          if (invitedRoom) {
            setActiveRoomId(invitedRoom);
            setActiveRoomCode(params.get('code') || undefined);
            setPage('rooms');
          }
        }
      } catch {
        if (!cancelled) {
          setServerOnline(false);
        }
      } finally {
        if (!cancelled) setSessionLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const navigate = useCallback((p: AppPage) => {
    setAvatarCustomizerActive(false);
    setPage(p);
  }, []);

  const openProjectInEditor = useCallback((project: ProjectData | null, sceneOverride?: SceneData) => {
    setAvatarCustomizerActive(false);
    setActiveProject(project);
    setEditorInitialScene(sceneOverride || project?.scene || null);
    setPage('editor');
  }, []);

  const openCharacterCustomizer = useCallback(() => {
    setAvatarCustomizerActive(true);
    setPage('editor');
  }, []);

  const closeCharacterCustomizer = useCallback(() => {
    setAvatarCustomizerActive(false);
    setPage('home');
  }, []);

  const openRoom = useCallback((roomId: string, code?: string) => {
    setActiveRoomId(roomId);
    setActiveRoomCode(code);
    setPage('rooms');
  }, []);

  const clearEditorInitialScene = useCallback(() => setEditorInitialScene(null), []);

  useEffect(() => {
    publishHarnessState({
      page,
      serverOnline,
      userId: user?.id || null,
      userName: user?.displayName || null,
    });
  }, [page, serverOnline, user]);

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        serverOnline,
        sessionLoading,
        page,
        navigate,
        toasts,
        notify,
        dismissToast,
        activeProject,
        openProjectInEditor,
        avatarCustomizerActive,
        openCharacterCustomizer,
        closeCharacterCustomizer,
        activeRoomId,
        activeRoomCode,
        openRoom,
        pendingCompetitionId,
        setPendingCompetitionId,
        autosaveEnabled,
        setAutosaveEnabled,
        highContrast,
        setHighContrast,
        language,
        setLanguage,
        editorInitialScene,
        clearEditorInitialScene,
      }}
    >
      <div className={highContrast ? 'theme-high-contrast' : undefined}>{children}</div>
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve ser usado dentro de AppProvider');
  return ctx;
}
