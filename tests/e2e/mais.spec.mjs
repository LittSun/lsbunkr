import fs from 'node:fs';
import { createRequire } from 'node:module';
import { expect, mockApi, test } from './helpers.mjs';

const require = createRequire(import.meta.url);
const XLSX = require('../../vendor/xlsx-0.18.5.full.min.js');

const contrib = (over) => ({ ns: 0, pageid: 1, parentid: 1, user: 'Ana', size: 1000, sizediff: 10, comment: '', parsedcomment: '', ...over });

/* Wikidata simulado: duas páginas de contribuições (testa o "continue") e rótulos. */
async function mockWikidata(page, calls = []) {
	await mockApi(page, 'www.wikidata.org', (p) => {
		calls.push(p);
		if (p.list === 'usercontribs') {
			if (!p.uccontinue) {
				return { continue: { uccontinue: '20261215|2', continue: '-||' }, query: { usercontribs: [
					contrib({ revid: 101, title: 'Q42', timestamp: '2026-12-15T13:45:00Z', sizediff: 120,
						comment: '/* wbsetclaim-create:2||1 */ [[Property:P172]]: [[Q3472292]]',
						parsedcomment: 'Criou a declaração: <a href="/wiki/Property:P172">etnia</a>: <a href="/wiki/Q3472292">x</a>' }),
				] } };
			}
			return { query: { usercontribs: [
				contrib({ revid: 102, ns: 120, title: 'Property:P31', timestamp: '2026-12-15T14:00:00Z', sizediff: -5, comment: '/* wbsetlabel-set:1|pt */ instância de', parsedcomment: 'Mudou o rótulo [pt]: instância de' }),
			] } };
		}
		if (p.action === 'wbgetentities') {
			const labels = { Q42: 'Douglas Adams', P31: 'instância de', P172: 'etnia', Q3472292: 'Haiti' };
			const entities = {};
			for (const id of p.ids.split('|')) entities[id] = labels[id] ? { id, labels: { pt: { language: 'pt', value: labels[id] } } } : { id, missing: '' };
			return { entities };
		}
	});
}

async function download(page, button) {
	const [dl] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
	const file = test.info().outputPath(dl.suggestedFilename());
	await dl.saveAs(file);
	const wb = XLSX.read(fs.readFileSync(file));
	return { name: dl.suggestedFilename(), wb, rows: (sheet) => XLSX.utils.sheet_to_json(wb.Sheets[sheet]) };
}

test('aba Wikidata: consulta, rótulos, propriedades e PagePile', async ({ page }) => {
	const calls = [];
	await mockWikidata(page, calls);
	await page.route('https://pagepile.toolforge.org/api.php?*', (r) => r.fulfill({
		status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
		body: JSON.stringify({ wiki: 'wikidatawiki', pages: ['Q42', 'P31', 'Lixo'] }),
	}));
	await page.goto('/mais/');
	await page.fill('#input-text', 'Ana');
	await page.fill('#qid-text', 'P172\nP31\nQ3472292');
	await page.fill('#parcial-text', '05/08');
	await page.fill('#pagepile-id', '123');
	await page.press('#pagepile-id', 'Enter');
	await expect(page.locator('#status')).toContainText('PagePile #123 carregado: 2 QIDs/PIDs (1 item(ns) ignorado(s)');

	const { name, wb, rows } = await download(page, '#process-btn');
	expect(name).toMatch(/^contribs-wikidata-\d{4}-\d{2}-\d{2}\.xlsx$/);
	expect(wb.SheetNames).toEqual(['Todas as contribuições', 'Com QIDs destacados', 'Com PIDs destacados', 'Itens do PagePile']);
	const all = rows('Todas as contribuições');
	expect(all).toHaveLength(2);
	expect(all[0]).toMatchObject({ Parcial: '05/08', 'Nome de usuário': 'Ana', Q_value: 'Q42', bytes: 120, 'Geral/Homenageada': 'Homenageada', 'Declaração comum/selecionada': 'Selecionada' });
	expect(all[0]['Dado completo']).toContain('Douglas Adams (Q42)');
	// página de propriedade: reconhecida como P31 (antes ficava "Property:P31" e sem rótulo)
	expect(all[1]).toMatchObject({ Q_value: 'P31', 'Declaração comum/selecionada': 'Selecionada', Negativo: -5 });
	expect(all[1]['Dado completo']).toContain('instância de (P31)');
	expect(rows('Itens do PagePile')).toHaveLength(2);
	await expect(page.locator('#status')).toHaveText('Concluído. 2 contribuições exportadas.');
	// formato clássico da API, como antes
	expect(calls.every((p) => p.formatversion === '1')).toBe(true);
	expect(calls.filter((p) => p.list === 'usercontribs')).toHaveLength(2);
});

test('aba Wikipédia: artigos destacados e páginas novas', async ({ page }) => {
	await mockApi(page, 'pt.wikipedia.org', (p) => {
		if (p.list === 'usercontribs') return { query: { usercontribs: [
			contrib({ revid: 1, title: 'Sanité Belair', timestamp: '2026-12-15T10:00:00Z', new: '' }),
			contrib({ revid: 2, title: 'Outra', timestamp: '2026-12-15T11:00:00Z', comment: 'ver Victoria Montou' }),
			contrib({ revid: 3, title: 'Mais uma', timestamp: '2026-12-15T12:00:00Z' }),
		] } };
	});
	await page.goto('/mais/');
	await page.locator('#tablink-wiki').click();
	await expect(page.locator('#tab-wiki')).toBeVisible();
	await page.fill('#input-text-wiki', 'Ana');
	await page.selectOption('#article-preset-select', { index: 1 });
	await expect(page.locator('#article-text')).toHaveValue(/Sanité Belair/);
	const { wb, rows } = await download(page, '#process-btn-wiki');
	expect(wb.SheetNames).toEqual(['Todas as contribuições', 'Com artigos destacados']);
	const all = rows('Todas as contribuições');
	expect(all.map((r) => r['Página nova?'])).toEqual(['Sim', 'Não', 'Não']);
	expect(rows('Com artigos destacados').map((r) => r['Página'])).toEqual(['Sanité Belair', 'Outra']);
});

test('sem contas, avisa e não consulta', async ({ page }) => {
	await page.goto('/mais/');
	await page.click('#process-btn');
	await expect(page.locator('#status')).toHaveText('Adicione ao menos um usuário.');
});

test('abas da página com ARIA e teclado', async ({ page }) => {
	await page.goto('/mais/');
	await page.locator('#tablink-consulta').focus();
	await page.keyboard.press('ArrowRight');
	await expect(page.locator('#tablink-wiki')).toHaveAttribute('aria-selected', 'true');
	await expect(page.locator('#tab-wiki')).toBeVisible();
	await expect(page.locator('li[role="button"]')).toHaveCount(0);
});

test('datas padrão: hoje e mais seis dias, no fuso local', async ({ page }) => {
	await page.clock.install({ time: new Date('2026-12-15T23:30:00-03:00') });
	await page.goto('/mais/');
	await expect(page.locator('#date-start')).toHaveValue('2026-12-15');
	await expect(page.locator('#date-end')).toHaveValue('2026-12-21');
	await expect(page.locator('#date-end-wiki')).toHaveValue('2026-12-21');
});
