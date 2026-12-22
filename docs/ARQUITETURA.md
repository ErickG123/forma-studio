# Arquitetura e Decisões Técnicas — Forma Studio

## 1. Análise do Repositório Inicial

Na análise da pasta de trabalho (`C:\Users\erick\Documentos\Github`), nenhum dos repositórios existentes era uma aplicação web de modelagem 3D ou multiplayer de desafios:
- `stduio`: projeto Remotion para vídeos do YouTube do Mangá Atlas.
- `poke-genesis`, `OMA`, `manga-atlas`, `manga-atlas-data`, `erickg.dev`, `ErickG123`: projetos independentes e não relacionados.

Por isso, o **Forma Studio** foi criado como um projeto novo e independente em `C:\Users\erick\Documentos\Github\forma-studio`, preservando intactos todos os demais repositórios.

## 2. Stack Escolhida e Justificativa

| Camada | Tecnologia | Motivo | Limites conhecidos |
|---|---|---|---|
| Interface | React 19 + TypeScript + Vite 6 | Build rápido, tipagem estrita, excelente DX e compatibilidade moderna. | Sem SSR; foco em SPA interativa. |
| Ícones | `lucide-react` | Ícones consistentes e leves para painéis de estúdio. | — |
| Renderização 3D | `three` (direto, sem wrappers pesados) | Controle total sobre `OrbitControls`, `TransformControls`, raycasting, edição direta de `BufferGeometry`, alternância perspectiva/ortográfica, `GLTFExporter`/`GLTFLoader` e captura de viewport. | Requer gestão explícita de `dispose()` de geometrias e materiais (implementada no motor). |
| Backend & Multiplayer | Node.js 20+ (`http` + `ws`) | Sem dependências pesadas de framework; servidor autoritativo único para API REST e WebSocket. | Persistência atual em arquivo JSON atômico; para produção escalável, migrar para PostgreSQL + Redis pub/sub. |
| Estilo | CSS modular com tokens (`src/styles.css`) | Zero conflito de versão com Tailwind v4, estética dark-studio coesa, responsivo e acessível. | — |

## 3. Separação de Módulos

```text
forma-studio/
├── server/
│   ├── index.mjs          # API REST + servidor WebSocket autoritativo
│   ├── store.mjs          # Persistência JSON atômica, validações e seeds claramente marcados
│   ├── scoring.mjs        # Fórmula oficial de pontuação e rankings balanceados
│   └── data/              # Estado persistido em disco (criado em runtime)
├── src/
│   ├── types/
│   │   └── index.ts       # Tipos compartilhados (cena 3D, projeto, sala, competição, voto, perfil)
│   ├── engine/
│   │   ├── meshOps.ts     # Operações reais em BufferGeometry (extrude, inset, bevel, subdivide, mirror, smooth, slice)
│   │   ├── sceneIO.ts     # Serialização JSON, export/import GLB/glTF com validação
│   │   └── ViewportEngine.ts # Motor Three.js isolado do React (câmera, gizmo, seleção, snapshot, edit mode)
│   ├── services/
│   │   ├── api.ts         # Cliente REST tipado com tratamento de erros
│   │   └── wsClient.ts    # Cliente WebSocket com reconexão exponencial e fila de presença
│   ├── state/
│   │   └── appContext.tsx # Sessão do jogador, preferências, toasts e estado global
│   ├── components/
│   │   ├── AppShell.tsx   # Navegação principal, barra de status, modais e banners
│   │   ├── Viewport3D.tsx # Wrapper React fino do ViewportEngine
│   │   └── ModelPreviewModal.tsx # Visualizador 3D somente leitura para galeria/submissões
│   └── pages/
│       ├── HomePage.tsx
│       ├── EditorPage.tsx
│       ├── RoomsPage.tsx
│       ├── GalleryPage.tsx
│       ├── RankingsPage.tsx
│       ├── ProfilePage.tsx
│       └── SettingsPage.tsx
├── scripts/dev.mjs        # Sobe backend (3001) + Vite (5173) em conjunto
├── tests/server.test.mjs  # Testes automatizados da lógica autoritativa e validações do servidor
└── docs/
    ├── ARQUITETURA.md
    └── STATUS.md
```

## 4. Modelo de Sincronização Multiplayer

O servidor é a fonte de verdade para:
- Estado das salas (pública, privada por código, competição), participantes, presença, host e moderação.
- Chat com limite de tamanho, cooldown anti-spam (1.2s) e filtro de mensagens duplicadas consecutivas.
- Reações sociais em tempo real.
- Estado oficial das competições: `aguardando` → `criacao` → `votacao` → `encerrada`, avançado automaticamente pelo relógio do servidor.
- Envios finais bloqueados após submissão quando a competição exige trava.
- Votos auditáveis: impede autoavaliação, impede voto duplicado, só aceita votos na fase `votacao`, oculta autoria quando `blindVoting` está ativo e só revela resultados após o encerramento.

Para o MVP, **não** sincronizamos malhas vértice-a-vértice em tempo real entre jogadores editando o mesmo objeto (isso exigiria CRDT/OT 3D dedicado). Em vez disso, sincronizamos presença, status, chat, reações, estado oficial da competição e snapshots de pré-visualização das criações.

## 5. Riscos Técnicos e Mitigações

| Risco | Mitigação aplicada |
|---|---|
| Perda de performance com malhas complexas | Limite de objetos/vértices por projeto e aviso em operações de subdivisão; descarte (`dispose`) de recursos GPU ao remover objetos. |
| Corrupção de geometria em operações de edição | Geometrias normalizadas para não-indexadas nas operações de face, recálculo de normais e snapshot no histórico de desfazer/refazer. |
| Manipulação de resultados ou votos pelo cliente | Validação estrita no servidor: fase ativa, `voterId !== submission.authorId`, chave única `(competitionId, submissionId, voterId)`, cálculo de ranking somente no servidor. |
| Projetos ou uploads gigantes | Limite de payload na API (`12 MB` JSON/GLB), validação de schema antes de persistir e mensagens de erro claras. |
| Queda de conexão WebSocket | Reconexão automática com backoff, indicador visual de estado da conexão e ressincronização completa ao reconectar. |
| Dados de demonstração confundidos com reais | Todo dado seed inicial é explicitamente marcado com `isSample: true` e badge visual **Exemplo** na interface. |
| Direitos autorais em temas de anime | O gerador de temas guiados cria apenas prompts originais (ex.: "Herói original de anime", "Mascote de fantasia"), sem incluir personagens ou assets protegidos. |

## 6. Fórmula de Ranking Balanceada

Para evitar que jogadores ganhem pontos entrando repetidamente em salas ou apenas por tempo de conta:
- Pontuação **somente** é concedida em competições oficialmente encerradas com pelo menos 1 voto válido.
- Média da submissão = média ponderada dos critérios:
  - Criatividade: `35%`
  - Aderência ao tema: `35%`
  - Acabamento: `30%`
- Pontos da competição = `round(mediaFinal * 20) + bonusParticipacao(10) + bonusPodio(1º: 30, 2º: 20, 3º: 10)` quando há 2+ participantes.
- Sem pontos por entrar/sair de sala ou criar projetos vazios.
- O ranking semanal/mensal soma apenas resultados do período, permitindo que iniciantes disputem o topo de forma justa.
