# Runtime 3D e Ciclo de Vida de Recursos

## Separação de Cenas 3D
O projeto possui três contextos 3D independentes, cada um com câmera, controles e ciclo de vida próprios:
1. **Estúdio de Modelagem** (`features/editor` → `ViewportEngine`): `OrbitControls` + `TransformControls`, modo Objeto/Edição/Pintura, gizmos XYZ, snapping e histórico de desfazer/refazer.
2. **Lobby Caminhável** (`features/lobby/components/Lobby3D.tsx`): câmera em 3ª pessoa, avatar local/remoto, colisões AABB, portais interativos e `Modo Leve`.
3. **Visualização Somente Leitura / Show de Talentos** (`features/presentations` → `ViewportEngine({ readOnly: true })`): câmera orbital de inspeção sem gizmos nem mutação do modelo original.

## Política de Recursos GPU e Cleanup
- Objetos mutáveis do Three.js (`Scene`, `WebGLRenderer`, `BufferGeometry`, `Material`, `OrbitControls`, `TransformControls`) **nunca** entram em estado serializável ou stores persistidos.
- O estado serializável canônico do projeto (`SceneData` em `shared/types/scene.types.ts`) é sincronizado de forma declarativa via `ViewportEngine.syncScene()`.
- Todo componente que instancia WebGL executa `dispose()` completo no retorno do `useEffect`: cancela `requestAnimationFrame`, desconecta `ResizeObserver`, remove event listeners, encerra WebSockets do lobby e libera geometrias, materiais e o contexto `WebGLRenderer`.
- Interações contínuas (arraste de gizmo, pincelada) só gravam um único ponto no histórico de Undo/Redo ao soltar o ponteiro (`onTransformEnd` / `onElementGeometryCommit`).
