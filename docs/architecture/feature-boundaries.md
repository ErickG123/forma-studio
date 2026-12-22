# Fronteiras de Features e Grafo de Dependências

## Regras de Direção
- **`shared`** não importa `app`, `features` ou `engine`.
- **`engine`** importa apenas `@shared/types` e `three`.
- **`features/<x>`** importa apenas a API pública (`index.ts`) de outras features, de forma estritamente acíclica.
- **`app`** compõe `features`, `engine` e `shared`.

## Grafo Efetivo de Dependências

```mermaid
flowchart TD
    app["app (App, AppShell, AppProvider, AppRouter)"]
    home["features/home"]
    editor["features/editor"]
    rooms["features/rooms"]
    lobby["features/lobby"]
    competitions["features/competitions"]
    presentations["features/presentations"]
    results["features/results"]
    gallery["features/gallery"]
    projects["features/projects"]
    rankings["features/rankings"]
    profile["features/profile"]
    settings["features/settings"]
    engine["engine (ViewportEngine, meshOps, sceneIO)"]
    shared["shared (http, realtime, types, styles)"]

    app --> home
    app --> editor
    app --> rooms
    app --> gallery
    app --> rankings
    app --> profile
    app --> settings

    home --> projects
    home --> rooms
    home --> competitions
    home --> engine

    editor --> projects
    editor --> competitions
    editor --> engine

    rooms --> lobby
    rooms --> competitions
    rooms --> presentations
    rooms --> results

    gallery --> projects
    gallery --> presentations

    presentations --> competitions
    presentations --> engine

    results --> competitions
    projects --> profile

    engine --> shared
    lobby --> shared
    rooms --> shared
    competitions --> shared
    rankings --> shared
    profile --> shared
```

## Decisões de Desacoplamento Aplicadas
- **`lobby` não importa `rooms`**: `Lobby3D` recebe `LobbyRoomSlot[]` e callbacks (`onEnterRoom(roomId)`), eliminando qualquer ciclo entre `rooms` e `lobby`.
- **`ModelPreviewModal` em `features/presentations`**: usado por `gallery` e `rooms`, evitando que `shared` dependa do `engine` 3D.
- **Autoridade de competição**: `competitions`, `presentations` e `results` consomem estados oficiais do backend; nenhuma regra competitiva é decidida no cliente.
