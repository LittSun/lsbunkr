import fs from 'node:fs';
import { expect, mockApi, test } from './helpers.mjs';

const NOW = new Date('2026-12-15T15:00:00-03:00');

function mockPtwiki(page) {
	return mockApi(page, 'pt.wikipedia.org', (p) => {
		if (p.meta === 'siteinfo') return { query: {
			namespaces: { 0: { id: 0, name: '' }, 2: { id: 2, name: 'Usuário' }, 3: { id: 3, name: 'Usuário Discussão' }, 4: { id: 4, name: 'Wikipédia' } },
			tags: [{ name: 'Ronda', hitcount: 40 }],
		} };
		if (p.list === 'logevents') {
			if (p.letype === 'delete') return { query: { logevents: [] } };
			return { query: { logevents: [
				{ logid: 7, type: 'delete', action: 'delete', user: 'Ana', title: 'Lixo', ns: 0, timestamp: '2026-12-14T12:00:00Z', comment: 'ER', tags: ['Ronda'] },
			] } };
		}
		if (p.list === 'recentchanges') return { query: { recentchanges: [{ user: 'Bia' }] } };
		if (p.list === 'search') return { query: { search: [{ title: 'Usuário:Ana/common.js' }, { title: 'Usuário:Caio/vector.js' }] } };
		if (p.list === 'usercontribs') {
			if (p.ucdir === 'newer') return { query: { usercontribs: [{ timestamp: '2026-12-01T10:00:00Z' }] } };
			return { query: { usercontribs: [
				{ user: 'Ana', ns: 3, title: 'Usuário Discussão:Zé', timestamp: '2026-12-14T13:00:00Z', comment: 'Aviso', revid: 5, sizediff: 10, tags: ['Ronda'] },
				{ user: 'Bia', ns: 0, title: 'Artigo', timestamp: '2026-12-13T09:00:00Z', comment: '=HYPERLINK("x")', revid: 6, sizediff: -3, tags: ['Ronda', 'mw-reverted'] },
			].filter((e) => p.ucuser.split('|').includes(e.user)) } };
		}
		if (p.prop === 'info|templates') return { query: { pages: [] } };
	});
}

test('carrega as estatísticas do período', async ({ page }) => {
	await page.clock.install({ time: NOW });
	await mockPtwiki(page);
	await page.goto('/ronda/');
	await expect(page.locator('#headline')).toHaveText('3 ações do Ronda, por 2 pessoas');
	await expect(page.locator('#kpis')).toContainText('instalações no common.js');
	await expect(page.locator('#users tbody tr')).toHaveCount(2);
	await expect(page.locator('#status')).toContainText('3 ações');
	// filtro por clique numa pessoa
	await page.locator('#users tbody tr', { hasText: 'Bia' }).click();
	await expect(page.locator('#feedTitle')).toHaveText('Ações: Bia');
	await expect(page.locator('#feed li')).toHaveCount(1);
});

test('CSV exportado neutraliza fórmulas', async ({ page }) => {
	await page.clock.install({ time: NOW });
	await mockPtwiki(page);
	await page.goto('/ronda/');
	await expect(page.locator('#headline')).toContainText('ações do Ronda');
	const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#csv')]);
	const csv = fs.readFileSync(await dl.path(), 'utf8');
	expect(csv).toContain('"\'=HYPERLINK(""x"")"');
	expect(csv.split('\n')[0]).toContain('tipo,data_utc,usuario');
});

test('parâmetros da URL são preservados (?dias, ?fuso)', async ({ page }) => {
	await page.clock.install({ time: NOW });
	await mockPtwiki(page);
	await page.goto('/ronda/?dias=7&fuso=utc');
	await expect(page.locator('.presets button[data-d="7"]')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('.tz button[data-tz="utc"]')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('#headline')).toContainText('ações do Ronda');
	expect(page.url()).toContain('dias=7');
	expect(page.url()).toContain('fuso=utc');
});

test('?wiki= de fora da Wikimedia é recusado sem consultar nada', async ({ page }) => {
	const external = [];
	page.on('request', (r) => { if (!r.url().startsWith('http://localhost') && !r.url().includes('raw.githubusercontent')) external.push(r.url()); });
	await page.goto('/ronda/?wiki=example.com');
	await expect(page.locator('#status')).toHaveText('Erro: O domínio "example.com" não é um wiki da Wikimedia.');
	expect(external).toEqual([]);
});
