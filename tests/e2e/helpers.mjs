// Base dos testes: nenhuma requisição sai para a internet (as APIs são simuladas),
// e qualquer erro no console, exceção ou violação de CSP faz o teste falhar.
import { test as base, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

export { expect };

export const fixture = (name) => fs.readFileSync(path.join(import.meta.dirname, '..', 'fixtures', name), 'utf8');

export const test = base.extend({
	problems: async ({}, use) => {
		await use([]);
	},
	page: async ({ page, problems }, use) => {
		page.on('console', (m) => {
			if (m.type() !== 'error') return;
			const text = m.text();
			// requisições externas bloqueadas de propósito (sem simulação) não contam
			if (/net::ERR_FAILED/.test(text)) return;
			problems.push(text);
		});
		page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
		await page.addInitScript(() => {
			document.addEventListener('securitypolicyviolation', (e) =>
				console.error(`CSP: ${e.violatedDirective} ${e.blockedURI}`));
		});
		// Padrão: tudo que não é o servidor local é bloqueado; cada teste simula o que usa.
		await page.route((url) => url.hostname !== 'localhost', (route) => {
			const url = route.request().url();
			if (url.includes('/w/load.php')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
			if (url.includes('raw.githubusercontent.com')) return route.fulfill({ status: 200, contentType: 'text/plain', body: fixture('ronda-changelog.md') });
			return route.abort('failed');
		});
		await use(page);
		expect(problems, 'erros no console da página').toEqual([]);
	},
});

/* Simula a api.php de um wiki: `handler(params)` devolve o JSON da resposta. */
export async function mockApi(page, host, handler) {
	await page.route(`https://${host}/w/api.php?*`, async (route) => {
		const params = Object.fromEntries(new URL(route.request().url()).searchParams);
		const body = handler(params);
		if (body === undefined) throw new Error(`Chamada não simulada em ${host}: ${JSON.stringify(params)}`);
		await route.fulfill({
			status: 200,
			contentType: 'application/json',
			headers: { 'Access-Control-Allow-Origin': '*' },
			body: JSON.stringify(body),
		});
	});
}
