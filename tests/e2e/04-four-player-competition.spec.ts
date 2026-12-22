import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { FormaGameDriver } from '../helpers/GameDriver';

const SHOT_DIR = 'tests/reports/screenshots';
fs.mkdirSync(SHOT_DIR, { recursive: true });

async function submitCreation(page: Page, title: string) {
  await page.getByRole('button', { name: /Abrir Editor p\/ Enviar/i }).click();
  await page.locator('.viewport-canvas canvas').waitFor({ state: 'visible', timeout: 10000 });
  const projNameInput = page.getByRole('textbox', { name: /Nome do projeto/i });
  await projNameInput.fill(title);
  await page.getByRole('button', { name: /Enviar Desafio/i }).click();
  await page.getByLabel(/Confirmo que esta criação/i).check();
  await page.getByRole('button', { name: /Confirmar envio final/i }).click();
  await page.getByRole('button', { name: /Salas & Lobby/i }).click();
}

async function voteAllOthersOnStage(page: Page, scoresByTitle: Record<string, number>) {
  await expect(page.getByRole('button', { name: /Abrir Show de Talentos/i })).toBeVisible({ timeout: 12000 });
  await page.getByRole('button', { name: /Abrir Show de Talentos/i }).click();
  const dialog = page.getByRole('dialog', { name: /Show de Talentos 3D/i });
  await expect(dialog).toBeVisible({ timeout: 8000 });

  const totalEntries = Object.keys(scoresByTitle).length + 1; // 4 obras no palco
  for (let i = 0; i < totalEntries; i++) {
    const stageHeading = (await dialog.locator('h2').first().textContent()) || '';
    const matchedKey = Object.keys(scoresByTitle).find((k) => stageHeading.includes(k));

    if (matchedKey) {
      const score = scoresByTitle[matchedKey];
      const starBtn = dialog.locator('.star-score-btn', { hasText: String(score) }).first();
      if (await starBtn.isVisible()) {
        await starBtn.click();
        await dialog.getByRole('button', { name: new RegExp(`Confirmar Nota ${score}`, 'i') }).click();
        await expect(dialog.getByText(/Avaliação registrada!/i)).toBeVisible({
          timeout: 8000,
        });
      }
    }

    const nextBtn = dialog.getByRole('button', { name: /Próxima/i });
    if (i < totalEntries - 1 && (await nextBtn.isVisible()) && (await nextBtn.isEnabled())) {
      await nextBtn.click();
    }
  }

  await dialog.getByLabel(/Fechar palco/i).click();
}

test('PLAY-RELEASE-05: Competição E2E real com 4 BrowserContexts, matriz exata (4.67, 4.33, 3.67, 3.00) e Top 3', async ({
  browser,
}) => {
  test.setTimeout(120000);
  const contexts = await Promise.all([
    browser.newContext(),
    browser.newContext(),
    browser.newContext(),
    browser.newContext(),
  ]);
  const pages = await Promise.all(contexts.map((c) => c.newPage()));
  const [pageA, pageB, pageC, pageD] = pages;

  try {
    const drivers = pages.map((p) => new FormaGameDriver(p));
    await Promise.all(drivers.map((d) => d.gotoHome()));

    const roomName = `Arena 4P ${Date.now().toString(36).slice(-4)}`;

    // Jogador A cria sala privada
    await drivers[0].openPlaySubmenu();
    await pageA.getByRole('button', { name: /Criar Sala/i }).click();
    await pageA.getByPlaceholder(/Arena Criativa/i).fill(roomName);
    await pageA.locator('.modal-card select').nth(1).selectOption('private');
    await pageA.getByRole('button', { name: /Criar e Entrar/i }).click();

    const codeBadge = pageA.getByText(/Código:\s*[A-Z0-9]+/i).first();
    await expect(codeBadge).toBeVisible({ timeout: 15000 });
    const rawCode = (await codeBadge.textContent()) || '';
    const codeMatch = rawCode.match(/Código:\s*([A-Z0-9]+)/i);
    const code = codeMatch ? codeMatch[1].trim() : '';
    expect(code.length).toBeGreaterThanOrEqual(4);

    // Jogadores B, C e D entram na mesma sala privada
    for (let idx = 1; idx < 4; idx++) {
      await drivers[idx].openPlaySubmenu();
      await pages[idx].getByRole('button', { name: /Encontrar Sala/i }).click();
      const card = pages[idx].locator('.item-card', { hasText: roomName }).first();
      await expect(card).toBeVisible({ timeout: 10000 });
      await card.getByRole('button', { name: /^Entrar$/i }).click();
      await pages[idx].getByPlaceholder(/A1B2C3/i).fill(code);
      await pages[idx].getByRole('button', { name: /Entrar na sala/i }).click();
    }

    // Todos os 4 navegadores enxergam 4 participantes
    for (const p of pages) {
      await expect(p.getByText(/Participantes \(4\//i)).toBeVisible({ timeout: 12000 });
    }

    // Jogador A inicia competição na sala
    await pageA.getByRole('button', { name: /Novo Desafio/i }).click();
    await pageA.getByPlaceholder(/Título da competição/i).fill('Torneio 4P Release');
    await pageA.getByRole('button', { name: /Iniciar Competição/i }).click();
    for (const p of pages) {
      await expect(p.getByText('Torneio 4P Release')).toBeVisible({ timeout: 10000 });
    }

    // Os 4 jogadores submetem suas obras
    await submitCreation(pageA, 'Obra Alpha');
    await submitCreation(pageB, 'Obra Beta');
    await submitCreation(pageC, 'Obra Gamma');
    await submitCreation(pageD, 'Obra Delta');

    // Jogador A avança para Votação
    await pageA.getByRole('button', { name: /Avançar Fase/i }).click();

    // Matriz determinística de votos:
    // Alpha (A): B=5, C=5, D=4 -> 14/3 = 4.67
    // Beta  (B): A=5, C=4, D=4 -> 13/3 = 4.33
    // Gamma (C): A=4, B=4, D=3 -> 11/3 = 3.67
    // Delta (D): A=3, B=3, C=3 ->  9/3 = 3.00
    await voteAllOthersOnStage(pageA, { 'Obra Beta': 5, 'Obra Gamma': 4, 'Obra Delta': 3 });
    await voteAllOthersOnStage(pageB, { 'Obra Alpha': 5, 'Obra Gamma': 4, 'Obra Delta': 3 });
    await voteAllOthersOnStage(pageC, { 'Obra Alpha': 5, 'Obra Beta': 4, 'Obra Delta': 3 });
    await voteAllOthersOnStage(pageD, { 'Obra Alpha': 4, 'Obra Beta': 4, 'Obra Gamma': 3 });

    // Jogador A encerra votação e abre Palco de Premiação Top 3
    await pageA.getByRole('button', { name: /Avançar Fase/i }).click();
    await expect(pageA.getByRole('button', { name: /Ver Palco Top 3/i })).toBeVisible({ timeout: 10000 });
    await pageA.getByRole('button', { name: /Ver Palco Top 3/i }).click();
    await expect(pageA.getByRole('heading', { name: /Palco de Premiação/i })).toBeVisible({ timeout: 8000 });
    const skipAnimBtn = pageA.getByRole('button', { name: /Pular animação/i });
    if (await skipAnimBtn.isVisible()) {
      await skipAnimBtn.click();
    }
    await expect(pageA.locator('.modal-card')).toContainText('4.67 / 5.00', { timeout: 8000 });

    const podiumText = (await pageA.locator('.modal-card').textContent()) || '';
    expect(podiumText).toContain('4.67');
    expect(podiumText).toContain('4.33');
    expect(podiumText).toContain('3.67');
    expect(podiumText).toContain('3.00');
    expect(podiumText).toContain('Obra Alpha');
    expect(podiumText).toContain('Obra Beta');
    expect(podiumText).toContain('Obra Gamma');
    expect(podiumText).toContain('Obra Delta');

    await pageA.screenshot({ path: `${SHOT_DIR}/09-podium-4players.png` });
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});
