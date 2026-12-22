# AGENTS.md — Forma Studio

## Missão do Repositório
**Forma Studio** é um jogo web social de modelagem 3D, lobby 3D caminhável, salas multiplayer com convites, competições com palco Show de Talentos, votação 1–5 e rankings de temporada.

## Stack Adotada
- **Frontend**: React 19 + TypeScript (`strict: true`) + Vite 6 + Three.js + `lucide-react` + CSS global com tokens (`src/shared/styles/global.css`).
- **Backend**: Node.js 20+ (`http` + `ws`) autoritativo em `server/index.mjs`, persistência atômica em `server/store.mjs` e regras competitivas puras em `server/scoring.mjs`.
- **Testes**: `npm run typecheck`, `npm run build`, `npm run test:server`.

## Arquitetura Frontend Feature-Based (`src/`)
- **`@app/*` (`src/app/`)**: composição da aplicação (`App.tsx`), `AppProvider` (sessão, navegação, toasts, idioma), `AppShell` e `AppRouter` (com `React.lazy` para `editor` e `rooms`). Não deve conter algoritmos 3D nem regras competitivas.
- **`@features/*` (`src/features/<feature>/`)**: módulos centrados nas capacidades do produto (`home`, `editor`, `projects`, `lobby`, `rooms`, `competitions`, `presentations`, `results`, `gallery`, `rankings`, `profile`, `settings`). Cada feature expõe uma API pública reduzida em `index.ts`.
- **`@engine` (`src/engine/`)**: infraestrutura 3D reutilizável (`ViewportEngine`, `meshOps`, `sceneIO`), independente de telas, salas, votação ou perfil.
- **`@shared/*` (`src/shared/`)**: utilitários transversais e contratos puros (`httpClient`, `ReconnectingSocketClient`, `scene.types`, `common.types`, `global.css`). **Nunca** importa `app/`, `features/` ou `engine/`.

## Regras de Dependência e Fronteiras
1. `app` → `features`, `engine`, `shared`.
2. `features/<x>` → seus módulos internos, `@shared/*`, `@engine`, e somente API pública (`@features/<y>`) de outra feature em direção acíclica documentada em `docs/architecture/feature-boundaries.md`.
3. `engine` → somente `@shared/types` e Three.js.
4. `shared` → somente bibliotecas externas/web APIs.
5. **Proibido** importar arquivos internos de outra feature (ex.: `@features/rooms/components/...`). Sempre passe pelo `index.ts` da feature.

## Como Criar uma Nova Feature
1. Crie `src/features/<nome>/` com apenas as subpastas necessárias (`pages/`, `components/`, `api/`, `model/`).
2. Exporte apenas o contrato público mínimo em `src/features/<nome>/index.ts`.
3. Componha a rota em `src/app/routing/AppRouter.tsx` (use `React.lazy` se a feature carregar recursos pesados).

## Regras Inegociáveis de Produto e 3D
1. **Autoridade no servidor**: prazos, fases, notas `1..5`, autovoto, duplicatas, quórum, desempates e pontos de temporada são decididos exclusivamente no servidor.
2. **Isolamento 3D**: loops WebGL (`ViewportEngine`, `Lobby3D`) rodam fora do estado React e sempre executam `dispose()` no cleanup do `useEffect`.
3. **Sem botões decorativos**: nenhum controle pode simular recurso inexistente.
4. **Honestidade de dados**: seeds de demonstração carregam `isSample: true` e selo **Exemplo**.
5. **Segurança**: nunca versionar segredos ou `server/data/`.
