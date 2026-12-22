import React, { Suspense, lazy } from 'react';
import { DEFAULT_MATERIAL, type SceneData } from '@shared/types';
import { GameLoadingScreen } from '@shared/ui/GameLoadingScreen';
import { GalleryPage } from '@features/gallery';
import { RankingsPage } from '@features/rankings';
import { ProfilePage, profileApi } from '@features/profile';
import { GameSettingsPage } from '@features/game-settings';
import { useApp } from '@app/providers/AppProvider';

const MainMenuPage = lazy(() =>
  import('@features/main-menu').then((m) => ({ default: m.MainMenuPage }))
);
const EditorPage = lazy(() =>
  import('@features/editor').then((m) => ({ default: m.EditorPage }))
);
const RoomsPage = lazy(() =>
  import('@features/rooms').then((m) => ({ default: m.RoomsPage }))
);

function makeStarterAvatar(color: string): SceneData {
  return {
    version: 1,
    backgroundColor: '#0f172a',
    lightingPreset: 'studio',
    objects: [
      {
        id: 'chr-torso',
        name: 'Tronco',
        type: 'capsule',
        position: [0, 0.9, 0],
        rotation: [0, 0, 0],
        scale: [0.85, 0.85, 0.65],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color },
      },
      {
        id: 'chr-head',
        name: 'Cabeça',
        type: 'sphere',
        position: [0, 1.75, 0],
        rotation: [0, 0, 0],
        scale: [0.64, 0.64, 0.64],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#fde68a' },
      },
    ],
  };
}

export const AppRouter: React.FC = () => {
  const {
    page,
    sessionLoading,
    avatarCustomizerActive,
    closeCharacterCustomizer,
    user,
    setUser,
    notify,
  } = useApp();

  if (sessionLoading) {
    return <GameLoadingScreen stage="Conectando sessão do criador..." />;
  }

  return (
    <Suspense fallback={<GameLoadingScreen stage="Carregando ambiente 3D..." />}>
      {page === 'home' && <MainMenuPage />}
      {page === 'editor' && (
        <EditorPage
          preparation={
            avatarCustomizerActive
              ? {
                  initialScene: user?.avatarScene || makeStarterAvatar(user?.avatarColor || '#38bdf8'),
                  label: 'Personalizar Meu Personagem',
                  onTestInLobby: (draft) => {
                    void profileApi
                      .updateProfile({ avatarScene: draft })
                      .then((res) => {
                        setUser(res.user);
                        notify('Personagem salvo e aplicado no menu principal!', 'success');
                        closeCharacterCustomizer();
                      })
                      .catch((err) => notify(String(err), 'error'));
                  },
                  onApplyAsAvatar: (draft) => {
                    void profileApi
                      .updateProfile({ avatarScene: draft })
                      .then((res) => {
                        setUser(res.user);
                        notify('Personagem ativo atualizado em todo o jogo!', 'success');
                        closeCharacterCustomizer();
                      })
                      .catch((err) => notify(String(err), 'error'));
                  },
                  onBackToLobby: () => closeCharacterCustomizer(),
                }
              : undefined
          }
        />
      )}
      {page === 'rooms' && <RoomsPage />}
      {page === 'gallery' && <GalleryPage />}
      {page === 'rankings' && <RankingsPage />}
      {page === 'profile' && <ProfilePage />}
      {page === 'settings' && <GameSettingsPage />}
    </Suspense>
  );
};
