import { expect, test } from './helpers.mjs';

test.beforeEach(async ({ page }) => {
	await page.goto('/ubx/');
});

test('gera o código e a prévia', async ({ page }) => {
	await page.fill('#f-id', 'PT');
	await page.fill('#f-info', 'Gosta de [[Wikipédia|wikis]]');
	await expect(page.locator('#prev-info a')).toHaveText('wikis');
	await expect(page.locator('#code-out')).toContainText('| id       = PT');
	await expect(page.locator('#code-out')).toContainText('| info     = Gosta de [[Wikipédia|wikis]]');
	await page.locator('.seg-btn[data-type="1"]').first().click();
	await expect(page.locator('#code-out')).toContainText('{{subst:Userbox');
});

test('HTML da prévia é saneado, mas a formatação continua', async ({ page }) => {
	await page.fill('#f-info', '<b onclick="window.__xss=1">negrito</b><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" onerror="window.__xss=2"><a href="javascript:window.__xss=3">x</a><script>window.__xss=4</script>');
	await expect(page.locator('#prev-info b')).toHaveText('negrito');
	await expect(page.locator('#prev-info [onclick], #prev-info [onerror], #prev-info script')).toHaveCount(0);
	await expect(page.locator('#prev-info a')).not.toHaveAttribute('href', /javascript/);
	await page.locator('#prev-info a').click();
	expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});

test('abas: clique, setas do teclado e ARIA', async ({ page }) => {
	const basico = page.locator('#tablink-basico');
	const cores = page.locator('#tablink-cores');
	await expect(page.locator('#tabby')).toHaveAttribute('role', 'tablist');
	await expect(basico).toHaveAttribute('aria-selected', 'true');
	await basico.focus();
	await page.keyboard.press('ArrowRight');
	await expect(cores).toHaveAttribute('aria-selected', 'true');
	await expect(cores).toBeFocused();
	await expect(page.locator('#tab-cores')).toBeVisible();
	await expect(page.locator('#tab-basico')).toBeHidden();
	await page.keyboard.press('End');
	await expect(page.locator('#tab-dicas')).toBeVisible();
	await page.locator('#rtablink-about').click();
	await expect(page.locator('#rightabout')).toBeVisible();
	await expect(page.locator('#rtablink-about')).toHaveAttribute('aria-selected', 'true');
});

test('esquema de cores atualiza os campos', async ({ page }) => {
	await page.locator('#tablink-cores').click();
	await page.locator('.scheme-item', { hasText: 'Escuro' }).first().click();
	await expect(page.locator('#f-borderc')).toHaveValue('#000000');
	await expect(page.locator('#code-out')).toContainText('border-c = #000000');
});

test('imagem do Commons na caixa da esquerda', async ({ page }) => {
	await page.route('https://commons.wikimedia.org/w/api.php?*', (r) => r.fulfill({
		status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
		body: JSON.stringify({ query: { pages: { 1: { imageinfo: [{ url: 'https://upload.wikimedia.org/x/Foo.png' }] } } } }),
	}));
	await page.route('https://upload.wikimedia.org/**', (r) => r.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64') }));
	await page.fill('#f-id', '[[Arquivo:Foo.png|40px]]');
	await expect(page.locator('#prev-id img')).toHaveAttribute('src', 'https://upload.wikimedia.org/x/Foo.png');
	await expect(page.locator('#prev-id img')).toHaveAttribute('alt', 'Foo.png');
	await expect(page.locator('#img-status')).toContainText('Foo.png');
});
