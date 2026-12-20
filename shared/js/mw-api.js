/* Cliente mínimo da API do MediaWiki, compartilhado pelas ferramentas.
   Só fala com domínios da Wikimedia: o domínio pode vir da URL (?wiki= no
   Ronda) e não deve apontar para um servidor qualquer. */

const WIKIMEDIA_HOST =
	/^([a-z0-9-]+\.)*(wikipedia|wiktionary|wikibooks|wikiquote|wikisource|wikinews|wikiversity|wikivoyage|wikimedia|wikidata|wikifunctions|mediawiki)\.org$/i;

export function isWikimediaHost(host) {
	return typeof host === 'string' && WIKIMEDIA_HOST.test(host);
}

/* Uma chamada, com até `retries` novas tentativas para 429 e 5xx.
   formatversion 2 por padrão; quem depende do formato antigo passa formatversion: '1'. */
export async function api(host, params, { retries = 2, wait = 1500 } = {}) {
	if (!isWikimediaHost(host)) throw new Error(`O domínio "${host}" não é um wiki da Wikimedia.`);
	const query = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
	const url = `https://${host}/w/api.php?${query}`;
	for (let attempt = 0; ; attempt++) {
		const r = await fetch(url);
		if (r.ok) {
			const j = await r.json();
			if (j.error) throw new Error(j.error.info || j.error.code);
			return j;
		}
		if (attempt >= retries || (r.status !== 429 && r.status < 500)) throw new Error(`HTTP ${r.status}`);
		await new Promise((res) => setTimeout(res, wait * (attempt + 1)));
	}
}

/* Percorre todas as páginas de uma lista (query+continue), entregando cada lote. */
export async function each(host, params, listKey, onBatch, options) {
	let cont = {};
	for (;;) {
		const j = await api(host, { ...params, ...cont }, options);
		onBatch((j.query && j.query[listKey]) || []);
		if (!j.continue) return;
		cont = j.continue;
	}
}
