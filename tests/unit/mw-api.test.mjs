import assert from 'node:assert/strict';
import { test } from 'node:test';
import { api, each, isWikimediaHost } from '../../shared/js/mw-api.js';

test('isWikimediaHost aceita só wikis da Wikimedia', () => {
	for (const h of ['pt.wikipedia.org', 'www.wikidata.org', 'commons.wikimedia.org', 'meta.wikimedia.org', 'en.wiktionary.org', 'www.mediawiki.org']) assert.ok(isWikimediaHost(h), h);
	for (const h of ['example.com', 'wikipedia.org.evil.com', 'evilwikipedia.org', '', 'pt.wikipedia.org/x']) assert.ok(!isWikimediaHost(h), h);
});

function mockFetch(responses) {
	const calls = [];
	globalThis.fetch = async (url) => {
		calls.push(String(url));
		const r = responses.shift();
		return { ok: r.status === 200, status: r.status, json: async () => r.body };
	};
	return calls;
}

test('api recusa domínio de fora', async () => {
	await assert.rejects(api('example.com', {}), /não é um wiki/);
});

test('api tenta de novo em 429/5xx e para em 4xx', async () => {
	mockFetch([{ status: 503 }, { status: 200, body: { ok: 1 } }]);
	assert.deepEqual(await api('pt.wikipedia.org', { action: 'query' }, { wait: 1 }), { ok: 1 });
	mockFetch([{ status: 404 }]);
	await assert.rejects(api('pt.wikipedia.org', {}, { wait: 1 }), /HTTP 404/);
});

test('api respeita formatversion pedido', async () => {
	const calls = mockFetch([{ status: 200, body: {} }]);
	await api('pt.wikipedia.org', { formatversion: '1' });
	assert.match(calls[0], /formatversion=1/);
});

test('each segue o continue até o fim', async () => {
	const calls = mockFetch([
		{ status: 200, body: { query: { list: [1, 2] }, continue: { uccontinue: 'x', continue: '-||' } } },
		{ status: 200, body: { query: { list: [3] } } },
	]);
	const got = [];
	await each('pt.wikipedia.org', { action: 'query' }, 'list', (b) => got.push(...b));
	assert.deepEqual(got, [1, 2, 3]);
	assert.match(calls[1], /uccontinue=x/);
});
