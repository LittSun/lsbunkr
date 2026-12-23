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

/* Muita gente e muitas páginas eliminadas: antes, uma consulta para cada uma (HTTP 429). */
test('adoção e destino usam poucas consultas e o resultado fica guardado', async ({ page }) => {
	await page.clock.install({ time: NOW });
	const people = Array.from({ length: 60 }, (_, i) => `Pessoa ${i}`);
	const pages = Array.from({ length: 40 }, (_, i) => `Proposta ${i}`);
	let calls = [];
	await mockApi(page, 'pt.wikipedia.org', (p) => {
		calls.push(p);
		if (p.meta === 'siteinfo') return { query: { namespaces: { 0: { id: 0, name: '' }, 4: { id: 4, name: 'Wikipédia' } }, tags: [{ name: 'Ronda', hitcount: 900 }] } };
		if (p.list === 'recentchanges') return { query: { recentchanges: people.map((user) => ({ user })) } };
		if (p.list === 'search') return { query: { search: [] } };
		if (p.leaction === 'delete/delete') return { query: { logevents: pages.slice(0, 30).map((title) => ({ title, timestamp: '2026-12-14T12:00:00Z' })) } };
		if (p.list === 'logevents') return { query: { logevents: [] } };
		if (p.list === 'usercontribs') {
			const users = p.ucuser.split('|');
			if (p.ucprop === 'timestamp') return { query: { usercontribs: users.filter((u) => Number(u.slice(7)) < 20).map((user) => ({ user, timestamp: '2026-10-01T10:00:00Z' })) } };
			if (p.ucstart < '2026-11-17') return { query: { usercontribs: [] } };
			return { query: { usercontribs: users.map((user) => ({ user, ns: 4, title: `Wikipédia:Páginas para eliminar/${pages[Number(user.slice(7)) % 40]}`, timestamp: '2026-12-10T13:00:00Z', comment: '', revid: 1, sizediff: 1, tags: ['Ronda'] })) } };
		}
		if (p.prop === 'info|templates') return { query: { pages: p.titles.split('|').map((title) => ({ title, ns: 0, missing: true })) } };
	});
	await page.goto('/ronda/');
	await expect(page.locator('#adocaoNote')).toContainText('40 pessoas usaram o Ronda pela primeira vez');
	await expect(page.locator('#destino tbody')).toContainText('30 75%');
	await expect(page.locator('#destino tbody')).toContainText('10 25%');
	expect(calls.length).toBeLessThan(20);
	// segunda visita: a primeira vez de cada pessoa não é consultada de novo
	calls = [];
	await page.reload();
	await expect(page.locator('#adocaoNote')).toContainText('40 pessoas usaram o Ronda pela primeira vez');
	expect(calls.filter((p) => p.ucprop === 'timestamp')).toEqual([]);
});

test('HTTP 429: avisa, espera e continua', async ({ page, problems }) => {
	await page.clock.install({ time: NOW });
	await mockPtwiki(page);
	let refused = 0;
	await page.route(/ucdir=newer|ucprop=timestamp&|letag=Ronda&lestart=[^&]*&lelimit=max&leprop=user/, (route) => {
		if (refused++ < 3) return route.fulfill({ status: 429, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' });
		return route.fallback();
	});
	await page.goto('/ronda/');
	await expect(page.locator('#status')).toContainText('Limite de consultas da Wikimedia atingido');
	for (let i = 0; i < 12; i++) await page.clock.runFor(5000);
	await expect(page.locator('#adocaoNote')).toContainText('pela primeira vez neste período');
	await expect(page.locator('#status')).not.toContainText('Limite');
	// o navegador registra os 429 simulados no console
	for (let i = problems.length - 1; i >= 0; i--) if (/status of 429/.test(problems[i])) problems.splice(i, 1);
});
