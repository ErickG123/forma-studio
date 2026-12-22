import React from 'react';
import { AppProvider } from '@app/providers/AppProvider';
import { GameSettingsProvider } from '@features/game-settings';
import { AppShell } from '@app/layouts/AppShell';
import { AppRouter } from '@app/routing/AppRouter';

export const App: React.FC = () => {
  return (
    <GameSettingsProvider>
      <AppProvider>
        <AppShell>
          <AppRouter />
        </AppShell>
      </AppProvider>
    </GameSettingsProvider>
  );
};

export default App;
