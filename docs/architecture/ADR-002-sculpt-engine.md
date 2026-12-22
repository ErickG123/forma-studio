# ADR-002: Motor de Escultura Digital em BufferGeometry com Soldagem Lógica e Deduplicação de Simetria

- **Data**: 2026-12-22
- **Status**: Aceito

## Contexto
Para entregar escultura à mão livre fluida no navegador sobre a arquitetura Three.js já existente, precisamos evitar fendas em malhas não-indexadas, evitar força duplicada na costura de simetria e manter um único registro de Undo/Redo por pincelada.

## Decisão
1. Implementar as operações puras em `src/engine/sculpt/sculptOps.ts` (sem dependência de React ou DOM, testável diretamente via `node:test`).
2. Usar **mapa de vértices coincidentes + lista de adjacência** sobre `BufferGeometry` para que `Smooth`, `Draw`, `Grab`, `Pinch` e demais pincéis operem de forma contínua sem abrir fendas.
3. Armazenar máscara de proteção em `customGeometry.mask` (`number[]`), persistida junto ao projeto JSON.
4. Na simetria X/Y/Z, gerar combinações de reflexões locais e **deduplicar** por índice de vértice com peso máximo, travando a coordenada do plano em vértices da costura (`|coord| < 1e-3`).

## Limites Conhecidos
- Remeshing volumétrico por voxel (Marching Cubes) e rigging com skinning skeletal completo permanecem fora do escopo desta entrega para não expor implementações incompletas; foram substituídos por subdivisão controlada, simplificação espacial determinística e presets de poses em personagens modulares.
