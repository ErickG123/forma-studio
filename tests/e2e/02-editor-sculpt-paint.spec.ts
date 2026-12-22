import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { FormaGameDriver } from '../helpers/GameDriver';

const SHOT_DIR = 'tests/reports/screenshots';
fs.mkdirSync(SHOT_DIR, { recursive: true });

test('QA11-04, QA11-05 & QA11-06: Editor 3D real — primitivas, subdivisão, escultura por mouse, pintura PBR, undo/redo e salvamento', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  const driver = new FormaGameDriver(page);
  await driver.gotoHome();
  await driver.openFreeMode();

  // Adiciona Esfera e confirma criação via Harness
  await driver.addPrimitive('Esfera');
  const afterSphere = await driver.getHarnessSnapshot();
  expect(afterSphere).not.toBeNull();
  expect(afterSphere!.objectCount).toBeGreaterThanOrEqual(2);
  const trisBeforeSubdiv = afterSphere!.meshStats.triangles;

  // Entra no modo Escultura e subdivide a malha
  await driver.switchEditorMode('Escultura');
  await page.getByRole('button', { name: /\+ Subdividir/i }).click();

  await expect
    .poll(async () => (await driver.getHarnessSnapshot())?.meshStats.triangles ?? 0)
    .toBeGreaterThan(trisBeforeSubdiv);

  // Enquadra a esfera selecionada ('F') e executa pincelada real de mouse no canvas 3D
  await page.keyboard.press('f');
  const undoBeforeSculpt = (await driver.getHarnessSnapshot())?.undoDepth ?? 0;
  await driver.dragAcrossViewportCenter(50, 25, 10);
  await page.screenshot({ path: `${SHOT_DIR}/04-editor-sculpt.png` });

  // Alterna para Pintura, aplica acabamento Metálico e valida alteração real no Harness
  await driver.switchEditorMode('Pintura');
  await page.getByRole('button', { name: /^Metálico$/i }).click();
  await page.getByRole('button', { name: /Aplicar Material/i }).click();

  const afterPaint = await driver.getHarnessSnapshot();
  const selected = afterPaint!.objects.find((o) => o.id === afterPaint!.selectedObjectId);
  expect(selected?.metalness).toBeGreaterThan(0.8);
  expect(afterPaint!.undoDepth).toBeGreaterThan(undoBeforeSculpt);
  await page.screenshot({ path: `${SHOT_DIR}/05-editor-paint.png` });

  // Undo restaura metalicidade anterior e Redo reaplica
  await page.keyboard.press('Control+z');
  const afterUndo = await driver.getHarnessSnapshot();
  const selUndo = afterUndo!.objects.find((o) => o.id === afterUndo!.selectedObjectId);
  expect(selUndo?.metalness).toBeLessThan(0.5);

  await page.keyboard.press('Control+y');
  const afterRedo = await driver.getHarnessSnapshot();
  const selRedo = afterRedo!.objects.find((o) => o.id === afterRedo!.selectedObjectId);
  expect(selRedo?.metalness).toBeGreaterThan(0.8);

  // Salva o projeto no servidor
  await page.locator('.editor-topbar').getByRole('button', { name: /^Salvar$/i }).click();
  await expect(page.locator('.save-badge')).toContainText(/Salvo/i, { timeout: 10000 });

  expect(consoleErrors).toEqual([]);
});
