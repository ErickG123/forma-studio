# SDD — Lobby de Preparação 3D, Avatar Jogável e Cenário de Treinamento (`prep-lobby-spec.md`)

## 1. Visão e Separação de Responsabilidades
Antes do início de uma partida competitiva (enquanto a sala está em `waiting` ou entre rodadas), cada sala oferece um **Lobby de Preparação 3D** compartilhado (`RoomPrepLobby3D`):
- **Rascunho editável (`SceneData`)**: vive apenas na sessão local do editor de preparação; nunca é enviado a cada pincelada pela rede.
- **Teste local (`Testar personagem`)**: constrói um `THREE.Group` normalizado (`buildNormalizedAvatarGroup`) a partir do rascunho atual, permitindo caminhar, correr, testar rampas/colisões e iluminação localmente antes de publicar.
- **Avatar oficial aplicado (`Usar como avatar`)**: envia o snapshot validado ao servidor (`POST /api/rooms/:id/avatar`), que valida limites/schema (`validateScene`), incrementa `avatarVersion`, salva opcionalmente no perfil e transmite o snapshot validado aos demais participantes da sala via WebSocket.
- **Submissão competitiva**: permanece 100% separada do avatar social e do rascunho de preparação.

## 2. Normalização Segura do Avatar em Runtime (`src/engine/runtime/avatarBuilder.ts`)
- Calcula `Box3` do grupo gerado a partir de `SceneData`.
- Normaliza a escala uniforme para que a altura fique em `1.55` unidades (faixa segura `[0.4, 2.2]`), centraliza `X` e `Z` na origem e alinha a base inferior (`min.y`) exatamente em `y = 0`.
- A colisão e a velocidade do controlador permanecem fixas na raiz do jogador (cápsula/AABB de raio `0.55`), impedindo que modelos gigantes ou minúsculos alterem velocidade, colisão ou alcance.
- **Modelos sem rig**: acompanham posição, rotação e inclinação/bobbing suave não deformador durante a caminhada/corrida, com indicação explícita na interface de que o modelo não possui esqueleto articulado.

## 3. Cenário Fixo de Treinamento (`RoomPrepLobby3D`)
- **Praça de entrada**: ponto de spawn seguro `(0, 0, 7)` e botão **Entrada**.
- **Estação de Modelagem**: abre o editor completo (`EditorPage` em modo preparação) preservando rascunho e histórico; altera o status na sala para `modelando` e revoga `pronto` automaticamente.
- **Estação de Treinamento**: carrega uma **Esfera Subdividida** pronta para experimentar pincéis de escultura, simetria XYZ, pintura e materiais, com botão **Reiniciar Teste** (não apaga avatares nem projetos salvos).
- **Pista de Movimentação**: grid com marcações, rampa suave (elevação contínua de altura `y`), plataforma elevada e obstáculos AABB.
- **Área de Materiais**: alternância de iluminação (`Estúdio` / `Quente` / `Fria` / `Dramática`) para inspecionar acabamento fosco, metálico, brilhante e cristal.
