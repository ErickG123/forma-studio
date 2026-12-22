# Status das Funcionalidades — Forma Studio

Legenda:
- `[x]` Implementado e funcional
- `[~]` Parcial / requer infraestrutura externa para escala de produção
- `[ ]` Pendente (fora do escopo do MVP atual)

## Etapa 1 — Fundação e fluxo visual
- [x] Navegação principal (Início, Editor 3D, Salas e Competições, Galeria, Rankings, Perfil, Configurações/Ajuda)
- [x] Layout responsivo dark-studio com tokens CSS consistentes
- [x] Estados de carregamento, vazio, erro, conexão perdida/reconectando e salvamento em andamento
- [x] Toasts de retorno visual para ações principais

## Etapa 2 — Modelagem essencial e edição de malha
- [x] Viewport 3D interativa com Three.js (`OrbitControls` + `TransformControls`)
- [x] Alternância Perspectiva / Ortográfica
- [x] Vistas Frontal, Lateral, Superior, Isométrica e Enquadrar selecionado (`F`)
- [x] Alternância de grade, eixos, wireframe e presets de iluminação
- [x] Seleção pela viewport (raycasting) ou lista de objetos (Outliner)
- [x] Primitivas: cubo, esfera, cilindro, cone, plano e torus
- [x] Mover, rotacionar e escalar por gizmo e valores numéricos
- [x] Duplicar, excluir, agrupar, renomear e ocultar/exibir objetos
- [x] Histórico real de desfazer e refazer (`Ctrl+Z` / `Ctrl+Y`)
- [x] Encaixe em grade e encaixe angular
- [x] Atalhos de teclado com indicação na interface e página de Ajuda
- [x] Modo Edição com seleção de vértices, arestas e faces
- [x] Operações reais em geometria: Extrusão, Inset, Bevel (chanfro por aresta/face), Subdivisão, Espelhamento, Suavização/normais (smooth/flat) e Corte simples (plano/subdivisão de aresta)
- [x] Gizmo 3D com setas coloridas para mover objetos inteiros **e também** vértices, arestas e faces selecionadas no modo Edição
- [x] Restrição de eixo/plano (`Livre`, `X`, `Y`, `Z`, `XY`, `XZ`, `YZ`), alternância `Global` / `Local`, passo configurável de precisão (`0.1 / 0.25 / 0.5 / 1.0`), feedback ao vivo (`ΔX, ΔY, ΔZ`) e cancelamento (`Esc`)
- [x] Botões táteis de deslocamento `-Passo / +Passo` em X, Y e Z para telas sensíveis ao toque
- [x] Modo Pintura real (`Tab`): paleta predefinida + cor personalizada, aplicação por **objeto inteiro**, **face clicada** e **pincel sobre a superfície** (vertex colors reais com tamanho, intensidade e suavidade)
- [x] Prévia visual de material com acabamentos **Básico**, **Metálico** e **Brilhante**, controles de rugosidade e intensidade metálica, integrados ao desfazer/refazer e ao salvamento/exportação GLB/glTF/JSON
- [x] Aviso de histórico para operações pesadas de topologia
- [x] Materiais por objeto (cor, rugosidade, metalicidade, opacidade, emissivo), fundo e iluminação configuráveis

## Etapa 3 — Modo livre, persistência e galeria
- [x] Criar, salvar, reabrir, renomear, duplicar e excluir projetos no modo livre
- [x] Salvamento manual (`Ctrl+S`), salvamento automático e indicador de alterações não salvas
- [x] Versionamento de projetos (criar versão e restaurar)
- [x] Projetos privados vs publicação na galeria
- [x] Captura de imagem (PNG) da viewport para miniatura/apresentação
- [x] Exportação real para **GLB**, **glTF** e **JSON**
- [x] Importação real de **GLB**, **glTF** e **JSON** com validação e mensagens de erro claras
- [x] Galeria com busca, filtros (tema, categoria, data, popularidade), visualização 3D interativa somente leitura, curtidas, comentários e denúncia
- [x] Respeito à privacidade do perfil na exibição do autor

## Etapa 4 — Salas multiplayer e Lobby 3D
- [x] Salas públicas, privadas (por código e link de convite `?room=&code=`) e de competição com modo de jogo, descrição e limite configurável
- [x] Estado visível da sala (`Aguardando jogadores`, `Em andamento`, `Encerrada`) e ações do anfitrião (iniciar partida, encerrar sala, remover participante, travar chat)
- [x] Validação no servidor de convite, capacidade máxima e bloqueio de entrada em salas encerradas
- [x] Lobby 3D caminhável (`Lobby3D`) com avatar em 3ª pessoa, WASD/Setas, mouse drag, D-pad de toque, colisões AABB, avatares remotos via WebSocket, portais interativos e **Modo Leve**
- [x] Presença e estado do jogador em tempo real via WebSocket
- [x] Reconexão automática com indicador de estado
- [x] Chat com anti-spam (cooldown, tamanho máximo e bloqueio de duplicata)
- [x] Reações sociais em tempo real
- [x] Visualização de criações compartilhadas respeitando as regras da sala
- [x] Silenciar, bloquear e denunciar participante
- [~] Sincronização colaborativa vértice-a-vértice da mesma malha (não incluída no MVP; exige CRDT/OT 3D)

## Etapa 5 — Competições, Show de Talentos e Top 3
- [x] Criação de competições com tema, descrição, categoria, regras, critérios, sala e duração
- [x] Tema livre e tema guiado (sorteio de temas originais/IP-safe)
- [x] Fases controladas pelo servidor (`aguardando` → `criacao` → `votacao` → `encerrada`) com encerramento automático
- [x] Envio final com título, descrição, miniatura, regras e bloqueio após envio
- [x] Palco **Show de Talentos** 3D: apresenta uma criação por vez, nota de **1 a 5** (`1 = menor`, `5 = maior`), contagem de avaliações sem revelar notas individuais antes do fim
- [x] Votação restrita à fase de votação, sem autoavaliação, sem voto duplicado e com votação cega opcional
- [x] Cálculo oficial pela média aritmética (2 casas decimais) e desempate determinístico (maior nº de notas 5 → maior nº de votos → posição compartilhada)
- [x] Palco de premiação **Top 3** + lista dos demais participantes e indicação de votos insuficientes
- [x] Registro auditável de votos no servidor

## Etapa 6 — Rankings, perfil e produção
- [x] Ranking da competição atual, semanal/mensal, por categoria e histórico do jogador
- [x] Progressão balanceada e fórmula documentada
- [x] Perfil com nome, avatar, criações publicadas, histórico, conquistas e privacidade
- [~] Autenticação OAuth / JWT com banco de dados distribuído (atualmente usa sessão local por token opaco + persistência em arquivo JSON atômico; pronto para migrar para Postgres/Auth em produção)
