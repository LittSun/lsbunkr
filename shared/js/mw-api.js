/* Cliente mínimo da API do MediaWiki, compartilhado pelas ferramentas.
   Só fala com domínios da Wikimedia: o domínio pode vir da URL (?wiki= no
   Ronda) e não deve apontar para um servidor qualquer. */

const WIKIMEDIA_HOST =
	/^([a-z0-9-]+\.)*(wikipedia|wiktionary|wikibooks|wikiquote|wikisource|wikinews|wikiversity|wikivoyage|wikimedia|wikidata|wikifunctions|mediawiki)\.org$/i;

export function isWikimediaHost(host) {
	return typeof host === 'string' && WIKIMEDIA_HOST.test(host);
}

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

/* Fim da pausa por excesso de consultas (429). O limite da Wikimedia é por
   endereço IP e vale para todos os wikis: quando uma chamada o atinge, as
   outras também esperam, em vez de insistir em paralelo. */
let pausedUntil = 0;

/* Uma chamada, com até `retries` novas tentativas para 5xx e `limitRetries` para 429.
   O limite é contado por minuto, então a espera do 429 dobra a cada vez
   (3, 6, 12, 24, 48 s com o `wait` padrão) ou segue o Retry-After, se vier.
   `onWait(ms)` avisa quem chamou de que há uma espera por causa do limite.
   formatversion 2 por padrão; quem depende do formato antigo passa formatversion: '1'. */
export async function api(host, params, { retries = 2, limitRetries = retries, wait = 1500, onWait } = {}) {
	if (!isWikimediaHost(host)) throw new Error(`O domínio "${host}" não é um wiki da Wikimedia.`);
	const query = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
	const url = `https://${host}/w/api.php?${query}`;
	for (let failures = 0, limited = 0; ; ) {
		while (pausedUntil > Date.now()) await sleep(pausedUntil - Date.now());
		const r = await fetch(url);
		if (r.ok) {
			const j = await r.json();
			if (j.error) throw new Error(j.error.info || j.error.code);
			return j;
		}
		if (r.status === 429) {
			if (limited >= limitRetries) throw new Error('a Wikimedia limitou as consultas deste endereço; tente de novo em alguns minutos (HTTP 429)');
			const asked = Number(r.headers?.get('Retry-After')) * 1000;
			const ms = asked > 0 ? Math.min(asked, 120000) : wait * 2 ** (limited + 1);
			limited++;
			pausedUntil = Math.max(pausedUntil, Date.now() + ms);
			if (onWait) onWait(pausedUntil - Date.now());
		} else {
			if (failures >= retries || r.status < 500) throw new Error(`HTTP ${r.status}`);
			await sleep(wait * ++failures);
		}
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
