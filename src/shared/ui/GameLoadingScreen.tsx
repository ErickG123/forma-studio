import React, { useMemo } from 'react';
import { Box } from 'lucide-react';

const TIPS = [
  'Dica: No modo Escultura, segure Shift para suavizar ou Alt para inverter entre adicionar e subtrair volume.',
  'Dica: Ative a Simetria X na Escultura para modelar os dois lados de um personagem ao mesmo tempo.',
  'Dica: Pressione Tab no Editor 3D para alternar entre Objeto, Edição de Malha, Escultura e Pintura.',
  'Dica: Use Subdividir Malha antes de esculpir detalhes finos como olhos, orelhas e acessórios.',
  'Dica: No Lobby de Preparação da sala, teste seu personagem andando pela rampa antes de clicar em Usar como Avatar.',
];

interface GameLoadingScreenProps {
  stage?: string;
}

export const GameLoadingScreen: React.FC<GameLoadingScreenProps> = ({
  stage = 'Inicializando estúdio 3D...',
}) => {
  const tip = useMemo(() => TIPS[Math.floor(Math.random() * TIPS.length)], []);

  return (
    <div className="game-loading-screen" role="status" aria-live="polite">
      <div className="game-loading-card">
        <div className="menu-logo-mark" style={{ width: 52, height: 52 }}>
          <Box size={28} />
        </div>
        <h2 className="menu-logo-title" style={{ fontSize: 26, marginTop: 10 }}>
          FORMA <span>STUDIO</span>
        </h2>
        <div className="spinner" style={{ margin: '14px auto' }} />
        <p className="muted-sm">{stage}</p>
        <p className="muted-xs" style={{ marginTop: 14, maxWidth: 420 }}>
          {tip}
        </p>
      </div>
    </div>
  );
};
