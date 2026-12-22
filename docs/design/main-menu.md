# Menu Principal & Navegação — Forma Studio (Game UI V2)

## Estrutura da Tela Inicial (`src/features/main-menu/`)
- **Cenário 3D em tempo real (`MainMenuScene3D.tsx`)**: Ateliê criativo com pedestal iluminado exibindo o personagem real do jogador (`user.avatarScene` ou mascote padrão), bancada de madeira com esferas de materiais PBR (fosco, metálico dourado, brilhante, cristal), escultura toroidal dourada, planta estilizada e partículas ambientais (respeitando `GameSettings`). Pausa automática em abas inativas (`visibilitychange`) e fallback estático para indisponibilidade WebGL.
- **Menu vertical esquerdo (`MainMenuPage.tsx`)**: `Continuar` (condicional a projeto salvo), `Jogar` (destaque → submenu sobre o mesmo cenário 3D), `Modelagem Livre`, `Meus Projetos`, `Meu Personagem`, `Galeria`, `Rankings`, `Configurações` e `Créditos`. Suporte a mouse, `↑`/`↓`, `Enter`, `Esc` e áudio procedural opcional (`uiAudio.ts`).
- **Submenu Jogar**: `Partida Rápida`, `Encontrar Sala & Lobby 3D`, `Criar Sala`, `Entrar por Código`, `Competições & Desafios`, `Treinamento & Tutorial`, `Voltar`.
- **Menu de Pausa (`PauseMenuModal.tsx`)**: acessível via `Esc` fora do menu principal, com aviso explícito em multiplayer de que o cronômetro da sala não pausa.
