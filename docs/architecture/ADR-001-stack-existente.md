# ADR-001: Preservação da Stack React + TypeScript + Three.js + Node.js/WS

- **Data**: 2026-12-22
- **Status**: Aceito

## Contexto
O Prompt Mestre sugere Angular + ASP.NET Core Minimal APIs/SignalR/PostgreSQL apenas **se o repositório estiver vazio**, determinando explicitamente: *"Preserve a arquitetura e a stack existentes quando forem adequadas"*.

O repositório `forma-studio` já possui uma base funcional, tipada e validada com:
- React 19 + TypeScript strict + Vite 6
- Three.js direto (motor 3D isolado com `OrbitControls`, `TransformControls`, edição de malha, pintura por vértice e Lobby 3D)
- Backend autoritativo em Node.js 24 (`http` + `ws`) com persistência atômica em JSON e testes automatizados (`node:test`).

## Decisão
Preservar a stack atual e evoluí-la incrementalmente para cobrir todas as fases (00–13), mantendo separação clara entre domínio competitivo (`server/scoring.mjs`), persistência (`server/store.mjs`), motor 3D (`src/engine/`) e interface (`src/pages/`, `src/components/`).

## Consequências e Caminho de Evolução para Produção
- **Positivo**: entrega contínua de um jogo jogável a cada marco, zero retrabalho destrutivo e execução local com único comando (`npm run dev:full`) sem exigir instalação de PostgreSQL ou .NET SDK no ambiente local.
- **Limites conhecidos**: a persistência atual usa arquivo JSON atômico (`server/data/store.json`). Para escala horizontal em produção, `server/store.mjs` deve ser substituído por adaptador PostgreSQL + object storage (S3/R2) para blobs 3D/miniaturas + Redis pub/sub para múltiplas instâncias WebSocket.
