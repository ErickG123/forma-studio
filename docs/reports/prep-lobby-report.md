# Relatório — Lobby de Preparação 3D e Avatar Jogável (PREP-00 a PREP-06)

## 1. Resumo das Entregas
- **SDD & Contrato**: [prep-lobby-spec.md](file:///C:/Users/erick/Documentos/Github/forma-studio/docs/specifications/prep-lobby-spec.md).
- **Normalização Segura de Avatar (`@engine`)**: [avatarBuilder.ts](file:///C:/Users/erick/Documentos/Github/forma-studio/src/engine/runtime/avatarBuilder.ts) converte qualquer `SceneData` validado em `THREE.Group` normalizado (`TARGET_AVATAR_HEIGHT = 1.55`, centralizado em X/Z, pés em `y = 0`), isolando colisão e velocidade na raiz do controlador.
- **Cenário Fixo de Treinamento (`@features/lobby`)**: [RoomPrepLobby3D.tsx](file:///C:/Users/erick/Documentos/Github/forma-studio/src/features/lobby/components/RoomPrepLobby3D.tsx) com praça de entrada, Estação de Modelagem, Estação de Treinamento, pista com rampa suave + plataforma elevada + obstáculos AABB, seletor de iluminação (Estúdio/Quente/Fria/Dramática), Modo Leve, D-pad de toque e avatares remotos cacheados por `avatarVersion`.
- **Reutilização Integral do Editor**: [EditorPage.tsx](file:///C:/Users/erick/Documentos/Github/forma-studio/src/features/editor/pages/EditorPage.tsx) aceita `preparation` props com ações **Reiniciar Teste**, **Testar Personagem**, **Usar como Avatar** e **Voltar ao Lobby**, preservando 100% das ferramentas (escultura, simetria XYZ, edição de malha, pintura PBR, peças de personagem e Undo/Redo).
- **Integração na Sala & Multiplayer**: [RoomsPage.tsx](file:///C:/Users/erick/Documentos/Github/forma-studio/src/features/rooms/pages/RoomsPage.tsx) e [server/index.mjs](file:///C:/Users/erick/Documentos/Github/forma-studio/server/index.mjs) (`POST /api/rooms/:id/avatar` + WS `room_move`). Entrar em edição revoga `pronto` automaticamente (`status: 'modelando'`); teste local não altera a aparência vista pelos demais até confirmação explícita.

## 2. Limitações Conhecidas (Documentadas com Transparência)
- Modelos esculpidos ou montados com primitivas ainda não possuem **rigging skeletal com skinning articulado**; usam locomoção não deformadora coerente (deslocamento, rotação e bobbing suave), claramente sinalizada na interface.
- A competição continua usando seu próprio fluxo e snapshot de submissão, separado do avatar social de preparação.
