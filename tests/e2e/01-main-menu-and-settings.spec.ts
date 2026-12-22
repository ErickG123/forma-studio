import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { FormaGameDriver } from '../helpers/GameDriver';

const SHOT_DIR = 'tests/reports/screenshots';
fs.mkdirSync(SHOT_DIR, { recursive: true });

test('QA11-03 & QA11-06: Menu principal 3D, submenu Jogar, navegação por teclado, configurações persistentes e menu de pausa', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  const driver = new FormaGameDriver(page);
  await driver.gotoHome();

  // Sem scroll vertical indesejado em 1280x720
  const hasOverflow = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 2);
  expect(hasOverflow).toBe(false);

  // Screenshot do Menu Principal 3D
  await page.screenshot({ path: `${SHOT_DIR}/01-main-menu.png` });

  // Submenu Jogar preserva a cena 3D de fundo
  await driver.openPlaySubmenu();
  await expect(page.getByRole('button', { name: /Entrar por Código/i })).toBeVisible();
  await page.screenshot({ path: `${SHOT_DIR}/02-play-submenu.png` });

  // Volta com Escape
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Configurações/i })).toBeVisible();

  // Abre Configurações, altera Alto Contraste e aplica
  await driver.openSettings();
  await page.screenshot({ path: `${SHOT_DIR}/03-settings.png` });
  await page.getByRole('button', { name: /Acessibilidade/i }).click();
  await page.getByLabel(/Modo de alto contraste/i).check();
  await page.getByRole('button', { name: /^Aplicar$/i }).click();

  // Recarrega e valida persistência em localStorage
  await page.reload();
  await page.getByRole('heading', { name: /FORMA STUDIO/i }).waitFor({ state: 'visible' });
  const hasHighContrast = await page.evaluate(() =>
    document.documentElement.classList.contains('theme-high-contrast')
  );
  expect(hasHighContrast).toBe(true);

  // Abre Galeria e testa Menu de Pausa com Escape
  await page.getByRole('button', { name: /^Galeria$/i }).click();
  await expect(page.getByRole('heading', { name: /Galeria de Criações/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: /Menu de Pausa/i })).toBeVisible();
  await page.getByRole('button', { name: /Retornar ao Menu Principal/i }).click();
  await expect(page.getByRole('heading', { name: /FORMA STUDIO/i })).toBeVisible();

  expect(consoleErrors, `Erros inesperados no console: ${consoleErrors.join('; ')}`).toEqual([]);
});
