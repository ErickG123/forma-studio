import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { FormaGameDriver } from '../helpers/GameDriver';

const SHOT_DIR = 'tests/reports/screenshots';
fs.mkdirSync(SHOT_DIR, { recursive: true });

test('PLAY-RELEASE-01..04: Rigging/Animação, CSG Booleana Real e Pintura UV com Camadas pela UI', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const driver = new FormaGameDriver(page);
  await driver.gotoHome();
  await driver.openFreeMode();

  // 1. Adiciona uma Esfera para combinar via CSG com o Cubo inicial
  await driver.addPrimitive('Esfera');
  const beforeCsg = await driver.getHarnessSnapshot();
  expect(beforeCsg?.objectCount).toBe(2);

  // Move a Esfera para sobrepor com o Cubo inicial (posiciona próximo de [0.35, 0.5, 0])
  const posXInput = page.locator('input[type="number"]').first();
  await posXInput.fill('0.35');
  await posXInput.dispatchEvent('change');

  // Executa CSG União pela interface
  const csgPanel = page.getByTestId('csg-modifiers-panel');
  await expect(csgPanel).toBeVisible();
  await csgPanel.getByRole('button', { name: /^União$/i }).click();

  await expect.poll(async () => (await driver.getHarnessSnapshot())?.objectCount).toBe(1);
  const afterCsg = await driver.getHarnessSnapshot();
  expect(afterCsg?.meshStats.triangles ?? 0).toBeGreaterThan(12);

  // 2. Cria Rig Humanoide pela interface e testa clipe Walk
  const rigPanel = page.getByTestId('rig-panel');
  await expect(rigPanel).toBeVisible();
  await rigPanel.getByRole('button', { name: /Rig Humanoide/i }).click();
  await expect(rigPanel.getByText(/Skinning ativo/i)).toBeVisible({ timeout: 8000 });
  await rigPanel.getByLabel(/Clipe de animação do rig/i).selectOption('walk');

  // 3. Ativa Textura UV com Camadas, cria 2ª camada, pinta e aplica gradiente
  const uvPanel = page.getByTestId('uv-layers-panel');
  await expect(uvPanel).toBeVisible();
  await uvPanel.getByRole('button', { name: /Ativar Textura UV/i }).click();
  await expect(uvPanel.getByText('Camada Base')).toBeVisible({ timeout: 8000 });
  await uvPanel.getByRole('button', { name: /\+ Camada/i }).click();
  await expect(uvPanel.getByText('Camada 2')).toBeVisible({ timeout: 8000 });
  await uvPanel.getByRole('button', { name: /Pintar UV/i }).click();
  await uvPanel.getByRole('button', { name: /Aplicar Gradiente/i }).click();

  await page.screenshot({ path: `${SHOT_DIR}/10-editor-rig-csg-uv.png` });
  expect(errors).toEqual([]);
});
