export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';

export interface GameSettingsData {
  graphics: {
    quality: GraphicsQuality;
    resolutionScale: number; // 0.75 | 1 | 1.25
    antialias: boolean;
    shadows: boolean;
    particles: boolean;
    powerSaver: boolean;
  };
  audio: {
    muted: boolean;
    masterVolume: number; // 0..1
    uiVolume: number; // 0..1
  };
  controls: {
    mouseSensitivity: number; // 0.5..2.0
    invertCameraY: boolean;
  };
  gameplay: {
    showTips: boolean;
    showPlayerNames: boolean;
    autosave: boolean;
  };
  accessibility: {
    uiScale: number; // 0.9 | 1 | 1.1
    reducedMotion: boolean;
    highContrast: boolean;
  };
}

export const DEFAULT_GAME_SETTINGS: GameSettingsData = {
  graphics: {
    quality: 'auto',
    resolutionScale: 1,
    antialias: true,
    shadows: true,
    particles: true,
    powerSaver: false,
  },
  audio: {
    muted: false,
    masterVolume: 0.65,
    uiVolume: 0.55,
  },
  controls: {
    mouseSensitivity: 1.0,
    invertCameraY: false,
  },
  gameplay: {
    showTips: true,
    showPlayerNames: true,
    autosave: true,
  },
  accessibility: {
    uiScale: 1,
    reducedMotion: false,
    highContrast: false,
  },
};

export function resolveEffectivePixelRatio(settings: GameSettingsData): number {
  const base = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  if (settings.graphics.powerSaver || settings.graphics.quality === 'low') {
    return Math.min(1, settings.graphics.resolutionScale);
  }
  const cap = settings.graphics.quality === 'high' ? 2 : 1.5;
  return Math.min(cap, base * settings.graphics.resolutionScale);
}
