# Arquitetura Frontend Feature-Based — Forma Studio

## Visão Geral
O frontend foi reorganizado em quatro camadas explícitas com aliases configurados em `tsconfig.json` e `vite.config.ts`:

```text
src/
├── app/                      # Composição, providers globais, shell e roteamento lazy
│   ├── App.tsx
│   ├── layouts/AppShell.tsx
│   ├── providers/AppProvider.tsx
│   └── routing/AppRouter.tsx
├── engine/                   # Infraestrutura 3D reutilizável (Three.js isolado)
│   ├── index.ts
│   ├── runtime/ViewportEngine.ts
│   ├── geometry/meshOps.ts
│   └── io/sceneIO.ts
├── shared/                   # Infraestrutura transversal genérica (zero acoplamento a domínio)
│   ├── lib/http/httpClient.ts
│   ├── lib/realtime/roomSocketClient.ts
│   ├── styles/global.css
│   └── types/{scene.types.ts, common.types.ts, index.ts}
├── features/                 # Módulos orientados a capacidades do produto
│   ├── home/
│   ├── editor/               # Editor 3D, painéis decompostos, presets de personagem
│   ├── projects/             # CRUD e modelo canônico de projetos
│   ├── lobby/                # Lobby 3D caminhável com avatar e colisões
│   ├── rooms/                # Salas, convites, chat, participantes e realtime adapter
│   ├── competitions/         # Painel e criação de desafios, API de submissão e voto
│   ├── presentations/        # Palco Show de Talentos e visualizador 3D somente leitura
│   ├── results/              # Palco de premiação Top 3
│   ├── gallery/              # Exploração pública, curtidas e comentários
│   ├── rankings/             # Classificações e temporada ranqueada
│   ├── profile/              # Identidade, privacidade, conquistas e histórico
│   └── settings/             # Preferências, atalhos e idioma (pt-BR/en)
└── main.tsx
```

## Padrões de Implementação
- **Aliases**: `@app/*`, `@features/*`, `@engine`, `@shared/*`.
- **Code-splitting**: `EditorPage` e `RoomsPage` são carregadas sob demanda via `React.lazy` + `Suspense` em `AppRouter.tsx`.
- **Estado**: estado visual local via `useState`; sessão/navegação/toasts/idioma em `AppProvider`; transporte WebSocket encapsulado em adaptadores por feature (`RoomRealtimeAdapter`).
- **Tipos**: modelos de domínio residem em `features/<feature>/model/*.model.ts` e tipos canônicos 3D em `shared/types/scene.types.ts`.
