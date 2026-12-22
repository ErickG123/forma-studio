# Relatório de Evolução — Forma Studio (EVO-00 a EVO-13)

## 1. Matriz de Requisitos → Implementação → Evidência → Estado

| Fase | Capacidade | Implementação | Evidência | Estado |
|---|---|---|---|---|
| **EVO-00** | Auditoria, SDD de escultura e ADR | `docs/specifications/sculpting-spec.md`, `docs/architecture/ADR-002-sculpt-engine.md` | Documentado | **Concluído** |
| **EVO-01** | Escultura à mão livre: Draw, Subtract, Smooth, Grab, Mask, raio/força/falloff/espaçamento, cursor 3D, undo por stroke | `src/engine/sculpt/sculptOps.ts`, `src/engine/runtime/ViewportEngine.ts`, `src/features/editor/components/SculptPanel.tsx` | `tests/sculpt.test.mjs` (4/4) + build | **Concluído** |
| **EVO-02** | Simetria XYZ com deduplicação, trava de costura, cursor duplo espelhado, subdivisão (preservando cor/máscara) e simplificação | `src/engine/sculpt/sculptOps.ts`, `src/engine/geometry/meshOps.ts` | `tests/sculpt.test.mjs` | **Concluído** |
| **EVO-03** | Pincéis avançados: Inflate, Flatten, Pinch, Crease; filtro de face frontal; pressão da caneta; diagnóstico de malha | `src/engine/sculpt/sculptOps.ts`, `SculptPanel.tsx` | `tests/sculpt.test.mjs` + `typecheck` | **Concluído** |
| **EVO-04** | Materiais PBR avançados (Básico, Metálico, Brilhante, Cristal, Emissivo, Madeira, Pedra, Tecido, Plástico) | `src/shared/types/scene.types.ts`, `EditorPage.tsx` | Integrado a save/GLB | **Parcial** *(booleanas CSG, pilha de modifiers não destrutivos, voxel e decalques ficam para etapa posterior sem botões falsos)* |
| **EVO-05** | Criador de personagens modulares (Humanoide, Chibi, Mascote, Quadrúpede + peças individuais) | `src/features/editor/presets/characterParts.ts`, `EditorLeftPanel.tsx` | Build + editor | **Parcial** *(rigging skeletal com pesos/skinning e timeline de keyframes ficam para etapa dedicada)* |
| **EVO-06 / 07** | Competições (tema livre/guiado, ranqueada/casual, assíncrona, nota única 1–5 ou critérios) | `server/index.mjs`, `server/scoring.mjs`, `features/competitions/` | `tests/server.test.mjs` (2/2) | **Parcial** *(duplas/equipes cooperativas com locks por objeto e chaveamento de torneio ficam como próxima fase)* |
| **EVO-08** | Show de talentos 3D, aplausos separados, notas 1–5, média exata e Pódio Top 3 progressivo | `TalentShowModal.tsx`, `ResultsPodiumModal.tsx` | `tests/server.test.mjs` | **Concluído** |
| **EVO-09** | Lobby 3D caminhável com avatar, colisões, portais, avatares remotos WS e Modo Leve | `src/features/lobby/components/Lobby3D.tsx` | Integrado em `RoomsPage` | **Parcial** *(expansão para múltiplas zonas Museu/Ateliê pessoal é próxima etapa)* |
| **EVO-10** | Progressão de níveis e XP (`Aprendiz` → `Lenda`) calculada no servidor, separada das notas oficiais | `server/scoring.mjs`, `ProfilePage.tsx` | API `/api/profile` + UI | **Concluído** |
| **EVO-11** | Replay / Timelapse de checkpoints em visualização 3D somente leitura + captura PNG + exportação GLB/glTF | `src/features/editor/components/ReplayModal.tsx`, `EditorModals.tsx` | Integrado ao editor | **Concluído** *(exportação de vídeo WebM/MP4 depende de MediaRecorder/codec em fase futura)* |
| **EVO-12** | Assistente local determinístico: diagnóstico técnico de malha (vértices, triângulos, degenerados, densidade) | `diagnoseGeometry` em `sculptOps.ts`, `SculptPanel.tsx` | `tests/sculpt.test.mjs` | **Concluído** |
| **EVO-13** | Arquitetura feature-based, typecheck, build com code-splitting e suíte de testes | `npm run typecheck`, `npm run build`, `npm test` | Executado e validado | **Concluído** |

## 2. Como Testar a Escultura e o Fluxo Completo Localmente
1. Execute `npm run dev:full` em `C:\Users\erick\Documentos\Github\forma-studio`.
2. Abra `http://localhost:5173`, clique em **Novo Modelo (Modo Livre)**, adicione uma **Esfera** ou **Humanoide/Mascote**.
3. Clique em **Escultura** na barra superior (ou pressione `Tab` até **Escultura**).
4. Clique em **+ Subdividir** 1–2 vezes, mantenha **Eixo X** ativo e arraste sobre a superfície com **Draw**, **Subtract**, **Smooth**, **Grab**, **Inflate**, **Flatten**, **Pinch**, **Crease** ou **Mask**.
5. Clique no ícone de **Replay** (`Film`) para assistir ao timelapse dos checkpoints da sessão.
