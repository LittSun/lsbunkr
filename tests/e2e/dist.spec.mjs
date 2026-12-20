// Verificações sobre o resultado do build (dist/), sem navegador.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const dist = path.join(import.meta.dirname, '..', '..', 'dist');
const files = fs.readdirSync(dist, { recursive: true }).map(String).filter((f) => fs.statSync(path.join(dist, f)).isFile());
const read = (f) => fs.readFileSync(path.join(dist, f), 'utf8');

test('só arquivos do site são publicados', () => {
	for (const f of ['build.js', 'package.json', 'package-lock.json', 'README.md', '.gitignore', 'biome.json', 'playwright.config.mjs']) expect(files).not.toContain(f);
	expect(files.some((f) => /^(\.|tests[/\\]|scripts[/\\]|node_modules)/.test(f))).toBe(false);
	for (const f of ['index.html', '404.html', '_headers', 'version.json', 'assets/logo-dark.webp', 'shared/fonts.css']) expect(files).toContain(f);
});

test('todo .js/.css local referenciado no HTML tem ?v= (necessário para o cache longo)', () => {
	for (const f of files.filter((x) => x.endsWith('.html'))) {
		for (const [, url] of read(f).matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="?([^"\s>]+)/g)) {
			if (/^(https?:)?\/\//.test(url) || !/\.(js|css)(\?|$)/.test(url)) continue;
			expect(url, `${f}: ${url}`).toMatch(/\?v=\w+/);
		}
	}
});

test('imports entre módulos também têm ?v=', () => {
	for (const f of files.filter((x) => x.endsWith('.js') && !x.startsWith('vendor'))) {
		for (const [, url] of read(f).matchAll(/\b(?:import|export)\b[^;'"`]*?\bfrom\s*["']([^"']+)["']/g)) expect(url, `${f}: ${url}`).toMatch(/\?v=\w+$/);
	}
});

test('nenhum @import nem referência a CDN externo de scripts/fontes', () => {
	for (const f of files.filter((x) => x.endsWith('.css'))) expect(read(f), f).not.toMatch(/@import/);
	for (const f of files.filter((x) => x.endsWith('.html'))) expect(read(f), f).not.toMatch(/cdnjs\.cloudflare\.com|fonts\.googleapis\.com/);
});

test('_headers recebe os hashes dos scripts embutidos', () => {
	const h = read('_headers');
	expect(h).not.toContain('{{');
	expect(h).toMatch(/script-src 'self' 'sha256-[A-Za-z0-9+/=]+'/);
});
