import type { Page } from '@playwright/test';

export interface HarnessSnapshot {
  page: string;
  serverOnline: boolean;
  userId: string | null;
  userName: string | null;
  editorMode: string | null;
  selectedObjectId: string | null;
  objectCount: number;
  objects: Array<{
    id: string;
    name: string;
    type: string;
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
    color: string;
    roughness: number;
    metalness: number;
  }>;
  meshStats: { vertices: number; triangles: number };
  undoDepth: number;
  redoDepth: number;
}

export class FormaGameDriver {
  constructor(private page: Page) {}

  async gotoHome() {
    await this.page.goto('/');
    await this.page.getByRole('navigation', { name: /Menu principal do jogo/i }).waitFor({ state: 'visible', timeout: 15000 });
  }

  async openFreeMode() {
    await this.page.getByRole('button', { name: /Modelagem Livre/i }).click();
    await this.page.locator('.viewport-canvas canvas').waitFor({ state: 'visible', timeout: 15000 });
  }

  async openSettings() {
    await this.page.getByRole('button', { name: /Configurações/i }).click();
    await this.page.getByRole('heading', { name: /Configurações do Jogo/i }).waitFor({ state: 'visible' });
  }

  async openPlaySubmenu() {
    await this.page.getByRole('button', { name: /^Jogar/i }).click();
    await this.page.getByRole('button', { name: /Partida Rápida/i }).waitFor({ state: 'visible' });
  }

  async addPrimitive(label: 'Cubo' | 'Esfera' | 'Cilindro' | 'Cone' | 'Cápsula' | 'Plano' | 'Torus') {
    await this.page.getByRole('button', { name: new RegExp(`^${label}$`, 'i') }).click();
  }

  async switchEditorMode(mode: 'Objeto' | 'Edição' | 'Escultura' | 'Pintura') {
    await this.page.locator('.editor-topbar').getByRole('button', { name: new RegExp(mode, 'i') }).click();
  }

  /**
   * Executa uma pincelada real de mouse sobre o centro do canvas 3D da viewport.
   */
  async dragAcrossViewportCenter(dx = 45, dy = 20, steps = 8) {
    const canvas = this.page.locator('.viewport-canvas canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Viewport canvas não encontrado ou sem dimensões');
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    await this.page.mouse.move(cx - dx * 0.5, cy - dy * 0.5);
    await this.page.mouse.down();
    await this.page.mouse.move(cx + dx * 0.5, cy + dy * 0.5, { steps });
    await this.page.mouse.up();
  }

  async getHarnessSnapshot(): Promise<HarnessSnapshot | null> {
    return this.page.evaluate(() => {
      const w = window as unknown as { __FORMA_TEST_HARNESS__?: { getSnapshot: () => HarnessSnapshot } };
      return w.__FORMA_TEST_HARNESS__ ? w.__FORMA_TEST_HARNESS__.getSnapshot() : null;
    });
  }
}
