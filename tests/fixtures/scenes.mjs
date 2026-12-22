export function makeValidScene(overrides = {}) {
  return {
    version: 1,
    backgroundColor: '#0f172a',
    lightingPreset: 'studio',
    objects: [
      {
        id: 'obj-1',
        name: 'Personagem Teste',
        type: 'capsule',
        position: [0, 0.9, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        locked: false,
        material: {
          color: '#38bdf8',
          roughness: 0.45,
          metalness: 0.15,
          opacity: 1,
          emissive: '#000000',
        },
      },
    ],
    ...overrides,
  };
}

export function makeGiantScene() {
  return {
    version: 1,
    backgroundColor: '#0f172a',
    lightingPreset: 'studio',
    objects: [
      {
        id: 'giant-1',
        name: 'Gigante',
        type: 'box',
        position: [12, 50, -8],
        rotation: [0, 0, 0],
        scale: [20, 40, 20],
        visible: true,
        locked: false,
        material: {
          color: '#f59e0b',
          roughness: 0.3,
          metalness: 0.85,
          opacity: 1,
          emissive: '#000000',
        },
      },
    ],
  };
}
