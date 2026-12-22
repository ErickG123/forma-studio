import React, { useState } from 'react';
import {
  Monitor,
  Volume2,
  Gamepad2,
  Sliders,
  Eye,
  Globe,
  User,
  RotateCcw,
  Check,
  Maximize,
} from 'lucide-react';
import { uiAudio } from '@engine';
import { useApp } from '@app/providers/AppProvider';
import {
  DEFAULT_GAME_SETTINGS,
  type GameSettingsData,
  type GraphicsQuality,
} from '../model/gameSettings.model';
import { useGameSettings } from '../state/GameSettingsContext';

type SettingsTab = 'graphics' | 'audio' | 'controls' | 'gameplay' | 'accessibility' | 'language' | 'account';

const SHORTCUTS = [
  ['WASD / Setas', 'Movimentação no Lobby 3D'],
  ['Shift', 'Correr no Lobby / Smooth temporário na Escultura'],
  ['E', 'Interagir com estações e portais'],
  ['G / R / S', 'Mover / Rotacionar / Escalar no Editor'],
  ['X / Y / Z', 'Restringir eixo (Shift+X/Y/Z restringe plano)'],
  ['Tab', 'Alternar Objeto / Edição / Escultura / Pintura'],
  ['Alt', 'Inverter pincel de Escultura (Adicionar ↔ Subtrair)'],
  ['Ctrl + Z / Y', 'Desfazer / Refazer'],
  ['Ctrl + S', 'Salvar projeto'],
  ['Esc', 'Cancelar ação ativa / Menu de Pausa'],
];

export const GameSettingsPage: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const { settings, applySettings, resetSettings } = useGameSettings();
  const { language, setLanguage, setAutosaveEnabled, setHighContrast, navigate, notify } = useApp();
  const [tab, setTab] = useState<SettingsTab>('graphics');
  const [draft, setDraft] = useState<GameSettingsData>(() => JSON.parse(JSON.stringify(settings)));

  const handleApply = () => {
    applySettings(draft);
    setAutosaveEnabled(draft.gameplay.autosave);
    setHighContrast(draft.accessibility.highContrast);
    uiAudio.playConfirm();
    notify('Configurações aplicadas e salvas.', 'success');
    onClose?.();
  };

  const handleCancel = () => {
    setDraft(JSON.parse(JSON.stringify(settings)));
    uiAudio.playBack();
    onClose?.();
  };

  const handleReset = () => {
    resetSettings();
    setDraft(JSON.parse(JSON.stringify(DEFAULT_GAME_SETTINGS)));
    uiAudio.playConfirm();
    notify('Configurações restauradas para o padrão.', 'info');
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      notify('Tela cheia não suportada ou bloqueada pelo navegador.', 'warning');
    }
  };

  const applyQualityPreset = (q: GraphicsQuality) => {
    setDraft((prev) => ({
      ...prev,
      graphics: {
        ...prev.graphics,
        quality: q,
        shadows: q !== 'low',
        particles: q !== 'low',
        antialias: q !== 'low',
        resolutionScale: q === 'low' ? 0.75 : q === 'high' ? 1.25 : 1,
        powerSaver: q === 'low',
      },
    }));
  };

  const TABS: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ size?: number }> }> = [
    { id: 'graphics', label: 'Gráficos', icon: Monitor },
    { id: 'audio', label: 'Áudio', icon: Volume2 },
    { id: 'controls', label: 'Controles', icon: Gamepad2 },
    { id: 'gameplay', label: 'Jogabilidade', icon: Sliders },
    { id: 'accessibility', label: 'Acessibilidade', icon: Eye },
    { id: 'language', label: 'Idioma', icon: Globe },
    { id: 'account', label: 'Conta', icon: User },
  ];

  return (
    <div className="page-container">
      <div className="section-header">
        <div>
          <h1>Configurações do Jogo</h1>
          <p className="muted-sm">Todas as opções abaixo alteram o comportamento real da renderização, áudio e interface.</p>
        </div>
        <div className="row-gap-xs">
          <button className="btn btn-ghost btn-sm" onClick={handleReset}>
            <RotateCcw size={14} /> Padrões
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handleCancel}>
            Cancelar
          </button>
          <button className="btn btn-primary btn-sm" onClick={handleApply}>
            <Check size={14} /> Aplicar
          </button>
        </div>
      </div>

      <div className="settings-layout">
        <aside className="settings-sidebar">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                className={`settings-tab-btn ${tab === t.id ? 'active' : ''}`}
                onClick={() => {
                  setTab(t.id);
                  uiAudio.playHover();
                }}
              >
                <Icon size={16} /> <span>{t.label}</span>
              </button>
            );
          })}
        </aside>

        <section className="room-card stack-md">
          {tab === 'graphics' && (
            <>
              <h3>Gráficos & Renderização 3D</h3>
              <label className="field-row">
                <span>Preset de qualidade</span>
                <select
                  className="select-compact"
                  value={draft.graphics.quality}
                  onChange={(e) => applyQualityPreset(e.target.value as GraphicsQuality)}
                >
                  <option value="auto">Automática</option>
                  <option value="low">Baixa (economia máxima)</option>
                  <option value="medium">Média</option>
                  <option value="high">Alta</option>
                </select>
              </label>
              <label className="field-row">
                <span>Escala de resolução interna</span>
                <select
                  className="select-compact"
                  value={draft.graphics.resolutionScale}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      graphics: { ...p.graphics, resolutionScale: Number(e.target.value) },
                    }))
                  }
                >
                  <option value={0.75}>75% (Leve)</option>
                  <option value={1}>100% (Nativo)</option>
                  <option value={1.25}>125% (Nítido)</option>
                </select>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.graphics.antialias}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, graphics: { ...p.graphics, antialias: e.target.checked } }))
                  }
                />
                Antialiasing (bordas suavizadas)
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.graphics.shadows}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, graphics: { ...p.graphics, shadows: e.target.checked } }))
                  }
                />
                Sombras em tempo real
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.graphics.particles}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, graphics: { ...p.graphics, particles: e.target.checked } }))
                  }
                />
                Partículas ambientais no cenário 3D
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.graphics.powerSaver}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, graphics: { ...p.graphics, powerSaver: e.target.checked } }))
                  }
                />
                Modo economia de recursos (limita pixel ratio e detalhes)
              </label>
              <div>
                <button className="btn btn-secondary btn-sm" onClick={() => void toggleFullscreen()}>
                  <Maximize size={14} /> Alternar Tela Cheia
                </button>
              </div>
            </>
          )}

          {tab === 'audio' && (
            <>
              <h3>Áudio & Feedback Sonoro</h3>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.audio.muted}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, audio: { ...p.audio, muted: e.target.checked } }))
                  }
                />
                Silenciar todo o áudio
              </label>
              <label className="slider-field">
                <div className="field-row">
                  <span>Volume geral</span>
                  <span>{Math.round(draft.audio.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={draft.audio.masterVolume}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, audio: { ...p.audio, masterVolume: Number(e.target.value) } }))
                  }
                />
              </label>
              <label className="slider-field">
                <div className="field-row">
                  <span>Sons de interface</span>
                  <span>{Math.round(draft.audio.uiVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={draft.audio.uiVolume}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, audio: { ...p.audio, uiVolume: Number(e.target.value) } }))
                  }
                />
              </label>
              <div>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    uiAudio.configure(draft.audio);
                    uiAudio.playConfirm();
                  }}
                >
                  <Volume2 size={14} /> Testar Som
                </button>
              </div>
            </>
          )}

          {tab === 'controls' && (
            <>
              <h3>Controles & Atalhos</h3>
              <label className="slider-field">
                <div className="field-row">
                  <span>Sensibilidade da câmera</span>
                  <span>{draft.controls.mouseSensitivity.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={draft.controls.mouseSensitivity}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, controls: { ...p.controls, mouseSensitivity: Number(e.target.value) } }))
                  }
                />
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.controls.invertCameraY}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, controls: { ...p.controls, invertCameraY: e.target.checked } }))
                  }
                />
                Inverter eixo vertical (Y) da câmera
              </label>
              <div className="stack-xs">
                {SHORTCUTS.map(([key, desc]) => (
                  <div key={key} className="list-row">
                    <span className="muted-sm">{desc}</span>
                    <kbd>{key}</kbd>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'gameplay' && (
            <>
              <h3>Jogabilidade</h3>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.gameplay.autosave}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, gameplay: { ...p.gameplay, autosave: e.target.checked } }))
                  }
                />
                Salvamento automático de projetos no modo livre
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.gameplay.showTips}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, gameplay: { ...p.gameplay, showTips: e.target.checked } }))
                  }
                />
                Exibir dicas de modelagem nas telas de carregamento
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.gameplay.showPlayerNames}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, gameplay: { ...p.gameplay, showPlayerNames: e.target.checked } }))
                  }
                />
                Exibir nomes sobre os avatares nos cenários 3D
              </label>
            </>
          )}

          {tab === 'accessibility' && (
            <>
              <h3>Acessibilidade</h3>
              <label className="field-row">
                <span>Escala da interface</span>
                <select
                  className="select-compact"
                  value={draft.accessibility.uiScale}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      accessibility: { ...p.accessibility, uiScale: Number(e.target.value) },
                    }))
                  }
                >
                  <option value={0.9}>90% (Compacto)</option>
                  <option value={1}>100% (Padrão)</option>
                  <option value={1.1}>110% (Ampliado)</option>
                </select>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.accessibility.reducedMotion}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      accessibility: { ...p.accessibility, reducedMotion: e.target.checked },
                    }))
                  }
                />
                Reduzir animações e movimentos de câmera
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.accessibility.highContrast}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      accessibility: { ...p.accessibility, highContrast: e.target.checked },
                    }))
                  }
                />
                Modo de alto contraste
              </label>
            </>
          )}

          {tab === 'language' && (
            <>
              <h3>Idioma / Language</h3>
              <label className="field-row">
                <span>Idioma da interface</span>
                <select
                  className="select-compact"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'pt-BR' | 'en')}
                >
                  <option value="pt-BR">Português (Brasil)</option>
                  <option value="en">English</option>
                </select>
              </label>
            </>
          )}

          {tab === 'account' && (
            <>
              <h3>Conta & Privacidade</h3>
              <p className="muted-sm">
                Gerencie seu nome de exibição, avatar, bio, histórico de competições e visibilidade pública no Perfil.
              </p>
              <div>
                <button className="btn btn-primary btn-sm" onClick={() => navigate('profile')}>
                  <User size={14} /> Abrir Perfil e Privacidade
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
