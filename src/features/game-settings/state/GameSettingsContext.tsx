import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { uiAudio } from '@engine';
import { DEFAULT_GAME_SETTINGS, type GameSettingsData } from '../model/gameSettings.model';

const STORAGE_KEY = 'forma_studio_game_settings_v2';

function loadStoredSettings(): GameSettingsData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_GAME_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettingsData>;
    return {
      graphics: { ...DEFAULT_GAME_SETTINGS.graphics, ...(parsed.graphics || {}) },
      audio: { ...DEFAULT_GAME_SETTINGS.audio, ...(parsed.audio || {}) },
      controls: { ...DEFAULT_GAME_SETTINGS.controls, ...(parsed.controls || {}) },
      gameplay: { ...DEFAULT_GAME_SETTINGS.gameplay, ...(parsed.gameplay || {}) },
      accessibility: { ...DEFAULT_GAME_SETTINGS.accessibility, ...(parsed.accessibility || {}) },
    };
  } catch {
    return DEFAULT_GAME_SETTINGS;
  }
}

interface GameSettingsContextValue {
  settings: GameSettingsData;
  applySettings: (next: GameSettingsData) => void;
  resetSettings: () => void;
}

const GameSettingsContext = createContext<GameSettingsContextValue | null>(null);

export const GameSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<GameSettingsData>(() => loadStoredSettings());

  useEffect(() => {
    uiAudio.configure(settings.audio);
    document.documentElement.style.fontSize = `${Math.round(14 * settings.accessibility.uiScale)}px`;
    document.documentElement.classList.toggle('reduced-motion', settings.accessibility.reducedMotion);
    document.documentElement.classList.toggle('theme-high-contrast', settings.accessibility.highContrast);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  const applySettings = useCallback((next: GameSettingsData) => {
    setSettings(next);
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_GAME_SETTINGS);
  }, []);

  return (
    <GameSettingsContext.Provider value={{ settings, applySettings, resetSettings }}>
      {children}
    </GameSettingsContext.Provider>
  );
};

export function useGameSettings() {
  const ctx = useContext(GameSettingsContext);
  if (!ctx) throw new Error('useGameSettings deve ser usado dentro de GameSettingsProvider');
  return ctx;
}
