import { expect, test } from './helpers.mjs';

const PAGES = [
	['/', 'lsbunkr'],
	['/timetools/', 'TimeTools'],
	['/ubx/', 'Userboxes'],
	['/mais/', 'Mais+'],
	['/ronda/', 'Ronda'],
	['/license.html', 'Licença'],
];

for (const [url, title] of PAGES) {
	test(`${url} carrega com cabeçalho, rodapé e um só logotipo`, async ({ page }) => {
		const logos = [];
		page.on('request', (r) => { if (/\/assets\/logo-/.test(r.url())) logos.push(r.url()); });
		const res = await page.goto(url);
		expect(res.status()).toBe(200);
		await expect(page).toHaveTitle(new RegExp(title.replace('+', '\\+')));
		await expect(page.locator('.site-shell-nav a')).toHaveCount(5);
		await expect(page.locator('.site-shell-footer')).toContainText('licença');
		await expect(page.locator('.site-shell-logo')).toHaveAttribute('aria-label', 'lsbunkr');
		await page.waitForLoadState('networkidle');
		expect(logos).toHaveLength(1);
	});
}

test('menu marca a página atual', async ({ page }) => {
	await page.goto('/ubx/');
	await expect(page.locator('.site-shell-nav a[aria-current="page"]')).toHaveText('Userboxes');
});

test('alternar o tema troca o logotipo e é lembrado', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.goto('/');
	const bg = () => page.locator('.site-shell-logo').evaluate((el) => getComputedStyle(el).backgroundImage);
	expect(await bg()).toContain('logo-dark.webp');
	await page.getByRole('button', { name: /modo claro/i }).click();
	await expect(page.locator('html')).toHaveClass(/light/);
	expect(await bg()).toContain('logo-light.webp');
	await page.reload();
	await expect(page.locator('html')).toHaveClass(/light/);
});

test('rota inexistente responde 404 com a página própria', async ({ page, problems }) => {
	const res = await page.goto('/nao-existe');
	expect(res.status()).toBe(404);
	// o próprio 404 do documento aparece no console; é o esperado aqui
	const rest = problems.filter((p) => !/status of 404/.test(p));
	problems.length = 0;
	problems.push(...rest);
	await expect(page.locator('.code')).toHaveText('404');
});

test('URLs das ferramentas sem barra final redirecionam', async ({ page }) => {
	await page.goto('/ronda');
	expect(new URL(page.url()).pathname).toBe('/ronda/');
});
