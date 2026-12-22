# Relatório de Refatoração Arquitetural — React Feature-Based

## 1. Diagnóstico Inicial (Baseline)
Antes da refatoração, o frontend em `src/` apresentava organização por tipo técnico global:
- `src/types/index.ts` (7,2 KB) concentrava todos os tipos do produto.
- `src/services/api.ts` (7,3 KB) concentrava todos os endpoints REST.
- `src/pages/EditorPage.tsx` (73,8 KB) e `src/pages/RoomsPage.tsx` (41,5 KB) eram páginas monolíticas.
- `src/components/` misturava layout global (`AppShell`), lobby 3D (`Lobby3D`), palco (`TalentShowModal`), pódio (`ResultsPodiumModal`) e visualizador (`ModelPreviewModal`).
- `src/engine/` misturava motor reutilizável com presets de personagens do editor (`characterParts.ts`).

## 2. Mapeamento de Migração e Decomposição

| Origem | Destino | Ação |
|---|---|---|
| `src/App.tsx`, `src/components/AppShell.tsx`, `src/state/appContext.tsx` | `src/app/App.tsx`, `src/app/layouts/AppShell.tsx`, `src/app/providers/AppProvider.tsx`, `src/app/routing/AppRouter.tsx` | Reorganização + lazy loading de `EditorPage` e `RoomsPage` |
| `src/types/index.ts` | `src/shared/types/{scene.types,common.types}.ts` + `features/*/model/*.model.ts` | Decomposição por domínio |
| `src/services/api.ts` | `src/shared/lib/http/httpClient.ts` + `features/*/api/*.api.ts` | Separação de transporte HTTP genérico e APIs por feature |
| `src/services/wsClient.ts` | `src/shared/lib/realtime/roomSocketClient.ts` + `features/rooms/api/rooms.realtime.ts` | Separação de transporte WebSocket genérico e adaptador de sala |
| `src/styles.css` | `src/shared/styles/global.css` | Movimentação |
| `src/engine/{ViewportEngine,meshOps,sceneIO}.ts` | `src/engine/{runtime,geometry,io}/` + `src/engine/index.ts` | Encapsulamento via API pública `@engine` |
| `src/engine/characterParts.ts` | `src/features/editor/presets/characterParts.ts` | Movimentação para feature proprietária |
| `src/pages/EditorPage.tsx` | `src/features/editor/{pages/EditorPage.tsx, components/EditorLeftPanel.tsx, components/EditorModals.tsx, index.ts}` | Decomposição de painéis e modais |
| `src/pages/RoomsPage.tsx` | `src/features/rooms/{pages/RoomsPage.tsx, components/RoomLobbyView.tsx, components/RoomParticipantsPanel.tsx, components/RoomChatPanel.tsx}` + `src/features/competitions/components/{CompetitionsPanel.tsx, CreateCompetitionModal.tsx}` | Decomposição de salas e competições |
| `src/components/Lobby3D.tsx` | `src/features/lobby/components/Lobby3D.tsx` | Migração + desacoplamento de `rooms` via `LobbyRoomSlot` |
| `src/components/{ModelPreviewModal,TalentShowModal}.tsx` | `src/features/presentations/components/` | Migração para `presentations` |
| `src/components/ResultsPodiumModal.tsx` | `src/features/results/components/` | Migração para `results` |
| `src/pages/{Home,Gallery,Rankings,Profile,Settings}Page.tsx` | `src/features/{home,gallery,rankings,profile,settings}/pages/` | Migração + contratos públicos `index.ts` |

## 3. Verificações Executadas
- `npm run typecheck` (`tsc --noEmit`): **0 erros**
- `npm run build` (`vite build`): **ok**, com chunks separados para `editor` (14,25 kB gzip) e `rooms` (15,29 kB gzip).
- `npm run test:server`: **2/2 testes passaram** (unidade + integração).

## 4. Limites e Próximos Passos Opcionais
- `EditorPage.tsx` já teve o painel esquerdo e os 3 modais extraídos; o painel direito (`Objeto` / `Edição` / `Pintura`) pode ser extraído em uma próxima iteração para `EditorInspectorPanel.tsx` caso cresça ainda mais.
- `AppProvider.tsx` ainda coordena handoffs entre telas (`openProjectInEditor`, `openRoom`); futuramente pode ser substituído por roteamento com URLs completas (`react-router`) se o produto demandar múltiplas rotas profundas.
