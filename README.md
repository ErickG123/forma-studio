# Forma Studio

Jogo web social de modelagem 3D, salas multiplayer e competições criativas.

## Requisitos

- Node.js 20+ (testado com Node 24)
- Navegador moderno com suporte a WebGL

## Como executar localmente

```powershell
cd C:\Users\erick\Documentos\Github\forma-studio
npm install
npm run dev:full
```

- Frontend (Vite): `http://localhost:5173`
- Backend REST + WebSocket: `http://localhost:3001` (proxy automático em `/api` e `/ws`)

Você também pode rodar separadamente:

```powershell
npm run server   # inicia apenas o servidor Node (API + WS)
npm run dev      # inicia apenas o Vite
```

## Build e testes

```powershell
npm run typecheck
npm run build
npm run test:server
```

## Documentação

- [Arquitetura e decisões técnicas](docs/ARQUITETURA.md)
- [Status das funcionalidades](docs/STATUS.md)

## Limitações conhecidas (MVP)

- A persistência do servidor usa arquivo JSON atômico em `server/data/store.json`. Para produção multi-instância, substitua `server/store.mjs` por PostgreSQL e adicione Redis pub/sub para WebSockets.
- O conteúdo inicial de demonstração é explicitamente marcado com o selo **Exemplo**.
- A autenticação atual cria uma sessão de jogador persistida por token opaco no navegador (sem OAuth externo). Não envie senhas ou segredos reais para esta versão local.
- A importação/exportação suporta **GLB**, **glTF** e **JSON (Forma Studio)**. Outros formatos (como `.blend`, `.fbx` ou `.obj`) não são prometidos nem exibidos como suportados na interface.
