# Matriz de Validação e Relatório de Entrega — Forma Studio

## 1. Matriz Requisito → Implementação → Evidência

| Fase / Área | Requisito Principal | Implementação | Evidência |
|---|---|---|---|
| **00 — SDD & Fundação** | Arquitetura, ADRs, convenções, navegação, i18n pt-BR/EN | `AGENTS.md`, `docs/architecture/ADR-001-stack-existente.md`, `docs/specifications/SDD-00-visao-e-regras.md`, `src/components/AppShell.tsx` | Build limpo (`npm run build`), `tsc --noEmit` (0 erros) |
| **01 — Motor 3D & Transformação** | Primitivas (incl. Cápsula), gizmos XYZ, Global/Local, restrição de eixos/planos, snapping, precisão, cancelar (`Esc`), resetar, contagem v/tri | `src/engine/ViewportEngine.ts`, `src/pages/EditorPage.tsx` | Validado em build/tipagem estrita |
| **02 — Edição de Malha & Personagens** | Seleção de vértices/arestas/faces, gizmo de componentes, extrusão, inset, bevel, subdivisão, corte, espelho, suavização, peças de personagem base | `src/engine/meshOps.ts`, `src/engine/characterParts.ts` | Operações reais sobre `BufferGeometry` + Undo/Redo |
| **03 — Pintura & Materiais PBR** | Paleta, cor personalizada, conta-gotas, recentes, Básico/Metálico/Brilhante, prévia em esfera, Objeto/Face/Pincel, Simetria X, Borracha | `src/engine/meshOps.ts`, `src/engine/ViewportEngine.ts`, `src/pages/EditorPage.tsx` | Persistido em JSON e exportado em GLB/glTF |
| **04 — Modo Livre, Projetos & Tutorial** | Autosave, proteção contra saída sem salvar, versionamento, import/export GLB/glTF/JSON, tutorial interativo por ações reais, Desafio Solo | `src/engine/sceneIO.ts`, `src/pages/EditorPage.tsx` | Fluxo completo integrado ao backend |
| **05 — Lobby 3D Caminhável** | Avatar 3ª pessoa, WASD/Setas, Shift correr, mouse drag, D-pad toque, colisões AABB, botão Entrada, avatares remotos WS, portais, Modo Leve | `src/components/Lobby3D.tsx`, `server/index.mjs` | Loop Three.js isolado + presença WS |
| **06 — Salas & Convites** | Públicas/privadas, link `?room=&code=`, revogação de código, estados `waiting/in_progress/closed`, anfitrião, chat anti-spam, moderação | `server/index.mjs`, `src/pages/RoomsPage.tsx` | Testado em `tests/server.test.mjs` |
| **07–09 — Competição, Show de Talentos & Top 3** | Fases no servidor, regras congeladas, nota única 1–5 ou critérios, rejeição de 0/6, bloqueio autovoto/duplicata, média exata (`4.20`), desempate por proporção de notas 5, empates `1º/1º/3º`, pódio progressivo | `server/scoring.mjs`, `src/components/TalentShowModal.tsx`, `src/components/ResultsPodiumModal.tsx` | Testado em `tests/server.test.mjs` (unidade + integração) |
| **10–11 — Galeria, Perfil, Assíncrono & Temporadas** | Galeria 3D somente leitura, curtidas/comentários/denúncia, perfil com privacidade, conquistas, desafios assíncronos, ranking ranqueado (`100/60/30`) vs casual | `src/pages/GalleryPage.tsx`, `src/pages/RankingsPage.tsx`, `src/pages/ProfilePage.tsx` | Testado em `tests/server.test.mjs` |

## 2. Como Demonstrar com 2 Navegadores/Sessões
1. Execute `npm run dev:full` em `C:\Users\erick\Documentos\Github\forma-studio`.
2. Abra `http://localhost:5173` em uma janela normal (**Jogador A**) e em uma janela anônima (**Jogador B**).
3. Ambos vão em **Salas & Competições**: podem andar e se ver em tempo real no **Lobby 3D**.
4. Jogador A cria uma sala privada, clica em **Copiar Convite** e abre o link na janela do Jogador B.
5. Jogador A cria um **Novo Desafio** (ex.: Ranqueado, Show de Talentos, 1–5). Ambos clicam em **Abrir Editor p/ Enviar**, montam/pintam seus modelos e enviam.
6. Jogador A avança para **Votação**; ambos abrem **Abrir Show de Talentos** e avaliam a criação do outro (1 a 5).
7. Jogador A encerra a votação e ambos visualizam o **Palco Top 3** e os **Rankings**.

## 3. Limitações Conhecidas e Backlog Residual
- **Persistência em produção**: usa `server/data/store.json` atômico; migrar para PostgreSQL + object storage S3/R2 + Redis pub/sub em deploy multi-instância.
- **Autenticação externa**: usa sessão opaca por navegador; adicionar OAuth/JWT em produção.
- **Escultura avançada / remeshing**: não expostos como botões falsos; pintura por pincel atua sobre vértices (subdividir malha melhora a resolução do traço).
- **Bundle frontend**: bundle único de ~1 MB antes de gzip devido ao Three.js; recomendável aplicar `manualChunks` / code-splitting no Vite para otimização futura.
