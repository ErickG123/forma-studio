# FORMA STUDIO — PLAYABLE RELEASE V1: Auditoria Inicial (REL-00)

- **Data:** 22/12/2026
- **Ambiente verificado:** Windows / PowerShell 5.1, Node.js `v24.18.0`, npm `11.5.2`, Vite `6.3.5`, React `19.1.0`, TypeScript `5.8.3`, Three.js `0.176.0`, Playwright `1.66.1` + Chromium `v1260`.
- **Infraestrutura local de banco:** `Docker 29.8.1` instalado no host, porém daemon do Docker Desktop inativo (`npipe:////./pipe/dockerDesktopLinuxEngine` inacessível); `psql` ausente no PATH.
- **Baseline verificada nesta sessão:**
  - `npm run typecheck`: PASS (0 erros).
  - `npm test`: PASS (17/17 testes Node em ~580 ms).

## Matriz Requisito → Estado Real → Ação de Implementação

| Área / Requisito | Evidência QA V1.1 | Estado Real | Ação em PLAYABLE RELEASE V1 | Teste Exigido |
| :--- | :--- | :--- | :--- | :--- |
| **REL-01**: Blindagem de cache `WeakMap` em `sculptOps.ts` | Cache baseado apenas em `pos.count` | Parcial (risco de staleness se `pos.array`, `index` ou topologia mudarem com mesmo `count`) | Validar `count`, referência de `pos.array`, `index.array` e `topologyRevision`, + `invalidateTopologyCache()` e `bumpTopologyRevision()` | Teste unitário de invalidação (subdivide, simplify, clone, swap de array, undo/redo) |
| **REL-02 (CHARACTER V2)**: Rigging, Skinning, Poses e Animações | Avatares customizados eram rígidos (fallback sem skinning) | Ausente | `RigData` versionado em `SceneObjectData`, `src/engine/rigging/rigOps.ts` (presets Humanoide e Quadrúpede, auto-binding com pesos normalizados, `THREE.SkinnedMesh`, clipes `idle`/`walk`/`run`, pose mode), UI no Editor e reprodução real no Menu, Lobby e Show de Talentos | `tests/engine/rigging.test.mjs` + E2E no navegador |
| **REL-03 (MODELING V3)**: Booleanas CSG reais e Modificadores | Apenas operações de malha única (Extrude, Inset, Bevel, Subdivide, Mirror, Split, Smooth) | Ausente | `src/engine/geometry/csgOps.ts` (CSG BSP real para União, Diferença e Interseção entre dois objetos selecionados com preservação de atributos e undo/redo) + pilha de modificadores não-destrutivos (`mirror`, `subdivide`) | `tests/engine/csg.test.mjs` + E2E no navegador |
| **REL-04 (PAINTING V2)**: Pintura UV com Camadas | Pintura por objeto, face e pincel via vertex colors | Parcial (sem UV/camadas) | `src/engine/painting/uvPaintLayers.ts` (`ensureUVs`, pilha de camadas `baseColor` com visibilidade, opacidade, criar/renomear/reordenar/mesclar/excluir, pincel UV via `hit.uv`, serialização no projeto e exportação GLB) + UI no Editor | `tests/engine/uv-layers.test.mjs` + E2E no navegador |
| **REL-05 (STORAGE V2)**: PostgreSQL + Migração JSON→PG | Persistência atômica em `server/data/store.json` | Ausente | `pg` driver, `docker-compose.yml`, `.env.example`, `server/db/migrations/001_init.sql`, `server/db/pgStore.mjs`, `server/storage/blobStore.mjs`, `scripts/migrate-json-to-pg.mjs` (`--dry-run` e idempotente), falha explícita sem fallback silencioso em `STORAGE_DRIVER=postgres` | `tests/server/storage-v2.test.mjs` (contrato + migração + integração real se `DATABASE_URL` ativo) |
| **REL-07 (PLAY-RELEASE-05)**: Competição E2E real com 4 navegadores | Existia apenas 2 navegadores E2E + 4 jogadores via API | Parcial | `tests/e2e/04-four-player-competition.spec.ts` com 4 BrowserContexts independentes, matriz A=4.67, B=4.33, C=3.67, D=3.00, Top 3, recarga e verificação de persistência | Execução real no Chromium + screenshots |
| **REL-08 / REL-09**: Smoke de produção, `qa.ps1` e Relatório Final | Build verificado estaticamente | Parcial | Teste E2E contra `vite preview` provando ausência de `__FORMA_TEST_HARNESS__`, atualização de `scripts/qa.ps1`, `docs/qa/coverage-matrix.md` e `FINAL-PLAYABILITY-REPORT.md` | `.\scripts\qa.ps1 -Suite Release` |
