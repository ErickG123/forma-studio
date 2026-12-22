# Especificação de Escultura Digital — Forma Studio (`sculpting-spec.md`)

## 1. Auditoria Inicial (EVO-00)
Antes desta evolução, o editor contava com modos `object`, `edit` (extrusão, inset, bevel, subdivisão, corte, espelho, suavização) e `paint` (paleta, objeto, face e pincel de cores por vértice com simetria X), mas **não possuía modo de escultura à mão livre**.

## 2. Arquitetura do Motor de Escultura (`src/engine/sculpt/sculptOps.ts`)
- **Representação editável**: `BufferGeometry` não-indexada com posições (`position`), normais (`normal`), cores opcionais (`color`) e atributo de máscara (`mask: Float32Array`, `0 = livre`, `1 = protegido`).
- **Soldagem lógica de vértices coincidentes**: malhas não-indexadas possuem vértices compartilhados entre triângulos na mesma coordenada espacial. O motor agrupa índices por chave espacial quantizada (`1e-4`), garantindo que toda deformação mova juntos os vértices coincidentes — **eliminando fendas** na superfície.
- **9 pincéis matematicamente distintos**:
  1. `draw` (Draw / Clay): desloca ao longo da normal média ponderada da vizinhança.
  2. `subtract` (Subtract / Carve): remove volume na direção oposta à normal média.
  3. `smooth` (Smooth): suavização Laplaciana com base na adjacência real de arestas (limitando encolhimento).
  4. `inflate` (Inflate / Deflate): expande/contrai cada vértice ao longo da sua **própria normal**.
  5. `grab` (Grab / Move): captura a vizinhança no `pointerdown` e translada pelo vetor 3D do arraste no plano da câmera.
  6. `flatten` (Flatten): projeta vértices sobre o plano local `(ponto de impacto, normal média)`.
  7. `pinch` (Pinch): puxa vértices radialmente em direção ao centro do pincel.
  8. `crease` (Crease / Detail): combina `pinch` + deslocamento acentuado ao longo da normal para sulcos/vincos.
  9. `mask` (Mask): pinta proteção `0..1` nos vértices (visualizada com escurecimento na viewport), com ações **Limpar**, **Inverter** e **Suavizar**.

## 3. Parâmetros, Interpolação e Simetria XYZ
- **Raio (`radius`)**: área 3D de atuação em espaço local do objeto.
- **Força (`strength`)**: magnitude controlada do deslocamento (combinada com pressão da caneta quando ativada).
- **Falloff (`smooth` | `linear` | `sharp`)**: curva de decaimento do centro até a borda do raio.
- **Espaçamento (`spacing`)**: interpola amostras intermediárias quando a distância percorrida excede `radius * spacing`, evitando lacunas em movimentos rápidos.
- **Filtro frontal (`frontFacesOnly`)**: ignora vértices cuja normal aponta contra a direção da câmera, evitando atravessar superfícies finas.
- **Simetria X, Y e Z**: gera os planos refletidos no espaço local do objeto, aplica **deduplicação por índice de vértice** (escolhendo o maior peso de falloff para não dobrar a força no plano central) e preserva a coordenada da costura (`|coord| < 1e-3`).

## 4. Resolução, Simplificação e Histórico
- **Subdivisão** (`subdivideGeometry`): divide 1 triângulo em 4 preservando cores e máscara, com limite de segurança (`40.000` triângulos de aviso / `48.000` máximo).
- **Simplificação** (`simplifyGeometry`): clusterização espacial determinística que reduz a contagem de triângulos mantendo malha fechada/válida, com suporte a Undo.
- **Histórico**: 1 único snapshot de Undo/Redo por pincelada completa (com cancelamento via `Esc`).
