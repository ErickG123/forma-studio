# Matriz de Cobertura QA — Forma Studio (PLAYABLE RELEASE V1)

Atualizada em **22/12/2026** após execução real dos testes Node (`31 PASS / 1 SKIP`), Benchmark de Escultura e **5 specs Playwright E2E no Chromium (`5/5 PASS`)**.

| ID | Área / Funcionalidade | Status Atual | Tipo de Evidência | Referência |
| :--- | :--- | :--- | :--- | :--- |
| QA-03 | Ausência de `__FORMA_TEST_HARNESS__` em `dist/` | **Implementada e validada** | Build + inspeção de bundle | `tests/security/security-and-integrity.test.mjs` |
| QA-05 | Menu Principal 3D, Submenu Jogar, Pausa e Teclado | **Implementada e validada** | E2E Chromium + screenshots | `tests/e2e/01-main-menu-and-settings.spec.ts` |
| QA-06 | Configurações (7 abas) com persistência pós-reload | **Implementada e validada** | E2E Chromium | `tests/e2e/01-main-menu-and-settings.spec.ts` |
| QA-07 | Editor 3D: 7 primitivas, 8 ops de malha, Undo/Redo, Save | **Implementada e validada** | Motor 3D + E2E Chromium | `tests/engine/editor-and-painting.test.mjs`, `02-editor-sculpt-paint.spec.ts` |
| QA-08 | Escultura Digital: 9 pincéis, simetria X/Y/Z, máscaras, simplificação | **Implementada e validada** | Motor 3D + E2E Chromium | `tests/sculpting/sculpt-full.test.mjs`, `02-editor-sculpt-paint.spec.ts` |
| REL-01 | Blindagem do `WeakMap` de topologia soldada (`topologyRevision` + array ref) | **Implementada e validada** | Motor 3D + Benchmark 38.4k tri | `tests/sculpting/topology-cache.test.mjs`, `tests/performance/sculpt-benchmark.test.mjs` |
| REL-02 | **CHARACTER V2**: Rigging (`humanoid`/`quadruped`), Skinning real (`THREE.SkinnedMesh`), Poses e Animações (`idle`/`walk`/`run`/`wave`/`celebrate`) | **Implementada e validada** | Motor 3D + E2E Chromium + screenshot | `tests/engine/rigging.test.mjs`, `tests/e2e/05-advanced-rig-csg-uv.spec.ts` |
| REL-03 | **MODELING V3**: Booleanas CSG reais (`union`/`difference`/`intersection`) e Modificadores não-destrutivos (`mirror`/`subdivide`) | **Implementada e validada** | Motor 3D (volumes exatos) + E2E Chromium | `tests/engine/csg.test.mjs`, `tests/e2e/05-advanced-rig-csg-uv.spec.ts` |
| REL-04 | **PAINTING V2**: Pintura UV com Camadas (visibilidade, opacidade, reordenação, mesclagem, gradiente, borracha, `CanvasTexture`) | **Implementada e validada** | Motor 3D (pixel-a-pixel) + E2E Chromium | `tests/engine/uv-layers.test.mjs`, `tests/e2e/05-advanced-rig-csg-uv.spec.ts` |
| QA-11 | Lobby de Preparação 3D, Avatar normalizado + animação skeletal no Menu/Lobby | **Implementada e validada** | Motor 3D + E2E Chromium | `tests/engine/editor-and-painting.test.mjs`, `03-multiplayer-and-competition.spec.ts` |
| QA-13..17 | Multiplayer 2 jogadores + Chat + Convite Privado + Show de Talentos + Top 3 | **Implementada e validada** | WebSocket + E2E 2 BrowserContexts | `tests/e2e/03-multiplayer-and-competition.spec.ts` |
| PLAY-RELEASE-05 | **Competição E2E real com 4 BrowserContexts** (A=4.67, B=4.33, C=3.67, D=3.00, 12 votos válidos, Top 3) | **Implementada e validada** | E2E 4 BrowserContexts + screenshot | `tests/e2e/04-four-player-competition.spec.ts` |
| REL-05 | **STORAGE V2**: Adaptador PostgreSQL (`pgStore.mjs`), `001_init.sql`, `LocalBlobStore`, `docker-compose.yml`, `migrate-json-to-pg.mjs` | **Parcial (bloqueada por infraestrutura local)** | Contratos + `--dry-run` PASS; teste vivo `SKIP` (Docker Desktop daemon inativo no host) | `tests/server/storage-v2.test.mjs` |
| QA-23 | Segurança: acesso privado, host-only, notas estritas `1..5`, anti-auto-voto | **Implementada e validada** | Integração + Segurança | `tests/security/security-and-integrity.test.mjs` |
