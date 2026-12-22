import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { FormaGameDriver } from '../helpers/GameDriver';

const SHOT_DIR = 'tests/reports/screenshots';
fs.mkdirSync(SHOT_DIR, { recursive: true });

test('QA11-07, QA11-08 & QA11-09: Multiplayer multi-contexto (2 navegadores), Lobby de Preparação, Show de Talentos e Top 3', async ({
  browser,
}) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  try {
    const driverA = new FormaGameDriver(pageA);
    const driverB = new FormaGameDriver(pageB);

    await Promise.all([driverA.gotoHome(), driverB.gotoHome()]);

    // Jogador A cria sala privada pelo submenu Jogar
    await driverA.openPlaySubmenu();
    await pageA.getByRole('button', { name: /Criar Sala/i }).click();
    await pageA.getByPlaceholder(/Arena Criativa/i).fill('Arena E2E Multi');
    await pageA.locator('.modal-card select').nth(1).selectOption('private');
    await pageA.getByRole('button', { name: /Criar e Entrar/i }).click();

    // Aguarda entrar na sala e captura o código privado exibido para o anfitrião
    const codeBadge = pageA.locator('.pill-sample', { hasText: /Código:/i });
    await expect(codeBadge).toBeVisible({ timeout: 10000 });
    const codeText = (await codeBadge.textContent()) || '';
    const code = codeText.replace(/.*Código:\s*/i, '').trim();
    expect(code.length).toBeGreaterThanOrEqual(4);

    // Captura screenshot do Lobby de Preparação 3D da sala
    await expect(pageA.locator('.prep-lobby-card')).toBeVisible();
    await pageA.screenshot({ path: `${SHOT_DIR}/06-room-prep-lobby.png` });

    // Jogador B entra na mesma sala privada pela lista + código
    await driverB.openPlaySubmenu();
    await pageB.getByRole('button', { name: /Encontrar Sala/i }).click();
    const roomCard = pageB.locator('.item-card', { hasText: 'Arena E2E Multi' }).first();
    await expect(roomCard).toBeVisible({ timeout: 10000 });
    await roomCard.getByRole('button', { name: /^Entrar$/i }).click();
    await pageB.getByPlaceholder(/A1B2C3/i).fill(code);
    await pageB.getByRole('button', { name: /Entrar na sala/i }).click();

    // Ambos veem 2 participantes na sala
    await expect(pageA.getByText(/Participantes \(2\//i)).toBeVisible({ timeout: 10000 });
    await expect(pageB.getByText(/Participantes \(2\//i)).toBeVisible({ timeout: 10000 });

    // Chat em tempo real de A para B
    await pageA.getByPlaceholder(/Escreva uma mensagem/i).fill('Pronto para modelar!');
    await pageA.getByPlaceholder(/Escreva uma mensagem/i).press('Enter');
    await expect(pageB.locator('.chat-messages')).toContainText('Pronto para modelar!', { timeout: 8000 });

    // Jogador A cria competição na sala
    await pageA.getByRole('button', { name: /Novo Desafio/i }).click();
    await pageA.getByPlaceholder(/Título da competição/i).fill('Desafio E2E Palco');
    await pageA.getByRole('button', { name: /Iniciar Competição/i }).click();
    await expect(pageB.getByText('Desafio E2E Palco')).toBeVisible({ timeout: 10000 });

    // Jogador A abre editor p/ enviar e submete sua criação
    await pageA.getByRole('button', { name: /Abrir Editor p\/ Enviar/i }).click();
    await pageA.locator('.viewport-canvas canvas').waitFor({ state: 'visible' });
    await pageA.getByRole('button', { name: /Enviar Desafio/i }).click();
    await pageA.getByLabel(/Confirmo que esta criação/i).check();
    await pageA.getByRole('button', { name: /Confirmar envio final/i }).click();

    // Jogador A retorna à sala e avança fase para Votação
    await pageA.getByRole('button', { name: /Salas & Lobby/i }).click();
    await pageA.getByRole('button', { name: /Avançar Fase/i }).click();

    // Jogador B abre Show de Talentos e vota nota 5 pela interface
    await expect(pageB.getByRole('button', { name: /Abrir Show de Talentos/i })).toBeVisible({ timeout: 10000 });
    await pageB.getByRole('button', { name: /Abrir Show de Talentos/i }).click();
    await expect(pageB.getByRole('heading', { name: /Palco Show de Talentos/i })).toBeVisible();
    await pageB.screenshot({ path: `${SHOT_DIR}/07-talent-show.png` });
    await pageB.locator('.star-score-btn', { hasText: '5' }).click();
    await pageB.getByRole('button', { name: /Confirmar Nota 5/i }).click();
    await expect(pageB.locator('.stage-vote-panel').getByText(/Avaliação registrada!/i)).toBeVisible({ timeout: 8000 });
    await pageB.getByLabel(/Fechar palco/i).click();

    // Jogador A encerra votação e abre Palco Top 3
    await pageA.getByRole('button', { name: /Avançar Fase/i }).click();
    await expect(pageA.getByRole('button', { name: /Ver Palco Top 3/i })).toBeVisible({ timeout: 10000 });
    await pageA.getByRole('button', { name: /Ver Palco Top 3/i }).click();
    await expect(pageA.getByRole('heading', { name: /Palco de Premiação/i })).toBeVisible();
    await expect(pageA.locator('.podium-score').first()).toContainText('5.00 / 5.00');
    await pageA.screenshot({ path: `${SHOT_DIR}/08-podium-top3.png` });
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
