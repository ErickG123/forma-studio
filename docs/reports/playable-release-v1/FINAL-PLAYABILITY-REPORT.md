# FORMA STUDIO — PLAYABLE RELEASE V1: Relatório Final de Jogabilidade

- **Data:** 22/12/2026
- **Ambiente:** Windows / PowerShell 5.1, Node.js `v24.18.0`, npm `11.5.2`, Vite `6.4.6`, React `19.1.0`, TypeScript `5.8.3`, Three.js `0.176.0`, Playwright `1.66.1` (Chromium `v1260`).
- **Classificação Final Honesta:** **`PLAYABLE_WITH_LIMITATIONS`**
  - **Motivo exato:** Todas as funcionalidades de gameplay 3D, Rigging/Skinning, CSG, Camadas UV e Multiplayer E2E de 4 navegadores foram implementadas e **100% aprovadas**. A única pendência para o gate `PLAYABLE` de produção é a execução do teste vivo contra PostgreSQL (`REL-05 Live PostgreSQL`), que ficou em `SKIP` exclusivamente porque o daemon do Docker Desktop não estava iniciado no host local (`npipe:////./pipe/dockerDesktopLinuxEngine` indisponível).

---

## 1. Resumo Executivo dos Resultados

| Suíte | Resultado | Detalhes |
| :--- | :--- | :--- |
| `npm run typecheck` | **PASS** | 0 erros TypeScript strict |
| `npm run build` | **PASS** | Bundle de produção gerado em `3.24s`; `__FORMA_TEST_HARNESS__` ausente de `dist/` |
| `npm test` (Node — 11 arquivos) | **31 PASS / 0 FAIL / 1 SKIP** | 1 `SKIP` explícito: `REL-05 (Live PostgreSQL)` aguardando `TEST_DATABASE_URL` |
| `npm run test:performance` | **1 PASS** | 38.400 triângulos (`115.200` vértices renderizados): Draw `6.86 ms`, Smooth `9.17 ms`, Simplify `29.76 ms` |
| `npm run test:e2e` (Chromium — 5 specs) | **5 PASS / 0 FAIL** | Inclui **4 BrowserContexts independentes** (`PLAY-RELEASE-05`) e **Rig/CSG/UV pela UI** (`PLAY-RELEASE-01..04`) |

---

## 2. Entregas Implementadas nesta Release

### REL-01 — Blindagem do Cache de Topologia Soldada
- `src/engine/sculpt/sculptOps.ts`: cache `WeakMap` blindado validando `count`, referência de `position.array`, referência de `index.array` e `userData.topologyRevision`.
- Adicionadas APIs explícitas `bumpTopologyRevision()`, `invalidateTopologyCache()` e `getTopologyCacheDiagnostics()`.
- Validado em `tests/sculpting/topology-cache.test.mjs`.

### REL-02 — CHARACTER V2: Rigging, Skinning, Poses e Animações
- `src/shared/types/scene.types.ts`: tipos versionados `RigData`, `BoneData`, `RigPoseData`, `RigPresetType`, `AnimationClipName`.
- `src/engine/rigging/rigOps.ts`: presets `humanoid` (12 ossos) e `quadruped` (9 ossos) proporcionais ao bounding box real, validação contra ciclos/NaN/índices fora da faixa, auto-binding com 4 influências normalizadas (`soma = 1`), construção real de `THREE.SkinnedMesh`, poses fixas e clipes procedurais (`rest`, `idle`, `walk`, `run`, `wave`, `celebrate`).
- Integrado em `ViewportEngine.ts`, `sceneIO.ts`, `avatarBuilder.ts` (`updateAvatarAnimation`), `MainMenuScene3D.tsx`, `RoomPrepLobby3D.tsx` e `AdvancedStudioPanel.tsx` (mantendo fallback rígido seguro quando não há rig).
- Validado em `tests/engine/rigging.test.mjs` (4/4 PASS) e E2E `tests/e2e/05-advanced-rig-csg-uv.spec.ts`.

### REL-03 — MODELING V3: Booleanas CSG Reais e Modificadores Não-Destrutivos
- `src/engine/geometry/csgOps.ts`: motor BSP CSG real para **União (`A ∪ B`)**, **Diferença (`A − B`)** e **Interseção (`A ∩ B`)** com tratamento de matrizes mundiais/locais, proteção contra geometria vazia e cálculo de volume assinado (`computeMeshSignedVolume`).
- Pilha de modificadores não-destrutivos (`mirror`, `subdivide`) com preview, toggle ligar/desligar e aplicação definitiva (`applyModifierStack`).
- Validado em `tests/engine/csg.test.mjs` (volumes exatos: `1.5`, `0.5`, `0.5` — 3/3 PASS) e E2E `05-advanced-rig-csg-uv.spec.ts`.

### REL-04 — PAINTING V2: Pintura UV com Camadas
- `src/engine/painting/uvPaintLayers.ts`: geração/preservação de UVs (`ensureGeometryUVs`), pilha de camadas com visibilidade, opacidade, reordenação, mesclagem para baixo (`mergeLayerDown`), pincel circular suave, borracha, gradiente vertical, composição RGBA e geração de `THREE.CanvasTexture` serializado em PNG data URLs no projeto.
- Validado pixel-a-pixel em `tests/engine/uv-layers.test.mjs` (2/2 PASS) e E2E `05-advanced-rig-csg-uv.spec.ts`.

### REL-05 — STORAGE V2: Adaptador PostgreSQL, Blob Store e Migração JSON → PostgreSQL
- Instalado driver oficial `pg`.
- Criados `docker-compose.yml` (PostgreSQL 16 + healthcheck), `.env.example`, `server/db/migrations/001_init.sql` (com `UNIQUE (competition_id, submission_id, voter_id)`), `server/storage/blobStore.mjs` (proteção contra path traversal + SHA-256), `server/db/pgStore.mjs`, `server/db/createStore.mjs` (bloqueia fallback silencioso para JSON quando `STORAGE_DRIVER=postgres` ou `NODE_ENV=production`) e `scripts/migrate-json-to-pg.mjs` (`--dry-run` e idempotente).
- Integrado no boot real de `server/index.mjs`.
- Validado em `tests/server/storage-v2.test.mjs` (4 PASS, 1 SKIP vivo).

### Bug Real Descoberto e Corrigido pelo E2E de 4 Jogadores
- Durante a execução de `04-four-player-competition.spec.ts`, o 4º jogador (`pageD`) voltou do Editor para a sala no exato instante em que o host avançou a competição para `votacao`, revelando uma corrida entre o HTTP `GET /api/rooms/:id` inicial e a reconexão do WebSocket.
- **Correção aplicada em `src/features/rooms/pages/RoomsPage.tsx`**: ao concluir a conexão/reconexão do WebSocket (`nextState === 'connected'`), o cliente ressincroniza `roomDetail` e `competitions` com o servidor autoritativo. Após o fix, todos os 4 navegadores completaram as 12 avaliações válidas e exibiram o pódio exato (`4.67`, `4.33`, `3.67`, `3.00`).

---

## 3. Evidências Visuais Inspecionadas
- `tests/reports/screenshots/09-podium-4players.png`: Palco de Premiação Top 3 de 4 navegadores independentes (`1º Obra Alpha 4.67/5.00`, `2º Obra Beta 4.33/5.00`, `3º Obra Gamma 3.67/5.00`, `4º Obra Delta 3.00/5.00`, `12 avaliações válidas`).
- `tests/reports/screenshots/10-editor-rig-csg-uv.png`: Viewport 3D exibindo malha resultante de CSG União (`1.742 triângulos`), deformada por Rig Humanoide (12 ossos, `walk`) com Textura UV em camadas (256×256) e gradiente aplicado.

---

## 4. Como Concluir o Gate `PLAYABLE` em Ambiente com Docker/PostgreSQL
1. Inicie o Docker Desktop no host.
2. Suba o PostgreSQL local: `docker compose up -d postgres`
3. Execute a migração: `$env:DATABASE_URL="postgres://forma:forma_dev_password@localhost:5432/forma_studio"; npm run migrate:pg`
4. Execute o teste vivo de Storage V2: `$env:TEST_DATABASE_URL="postgres://forma:forma_dev_password@localhost:5432/forma_studio"; .\scripts\qa.ps1 -Suite Storage`
5. Execute a suíte completa de release: `.\scripts\qa.ps1 -Suite Release`
