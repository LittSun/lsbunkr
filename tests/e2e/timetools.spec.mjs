import { expect, test } from './helpers.mjs';

test.beforeEach(async ({ page }) => {
	await page.goto('/timetools/');
});

test('horas, minutos e segundos → segundos', async ({ page }) => {
	await page.fill('#h', '1');
	await page.fill('#m', '2');
	await page.fill('#s', '5');
	await expect(page.locator('#result-hms2s .result-value')).toHaveText('3725');
});

test('segundos → h m s', async ({ page }) => {
	await page.click('[data-mode="s2hms"]');
	await page.fill('#sec-in', '3725');
	await expect(page.locator('#result-s2hms .result-value')).toHaveText('1h 2m 5s');
});

test('calculadora soma e subtrai linhas', async ({ page }) => {
	await page.click('[data-mode="calc"]');
	const rows = page.locator('.calc-row');
	await rows.nth(0).locator('[data-unit="h"]').fill('1');
	await rows.nth(1).locator('[data-unit="m"]').fill('30');
	await expect(page.locator('#result-calc .result-value')).toHaveText('01:30:00');
	await rows.nth(1).locator('.calc-sign-btn').click();
	await expect(page.locator('#result-calc .result-value')).toHaveText('00:30:00');
});

test('histórico guarda a conversão depois de uma pausa', async ({ page }) => {
	await page.fill('#h', '2');
	await expect(page.locator('.history-item')).toHaveCount(1, { timeout: 4000 });
	await expect(page.locator('.history-item .hi-to')).toHaveText('7200 s');
});
