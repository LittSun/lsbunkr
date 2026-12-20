/* Mais+ — interface. As duas abas (Wikidata e Wikipédia) usam a mesma
   estrutura; o que muda fica em `TABS`. */
import { api, each } from '../shared/js/mw-api.js';
import { initTabs } from '../shared/js/tabs.js';
import { QID_RE, chunkArray, finishWikidataRow, parseLines, toISODate, wikidataRow, wikiRow } from './contribs.js';
import { exportToXlsx, exportToXlsxWiki } from './export.js';

const $ = (id) => document.getElementById(id);
const WIKIDATA = 'www.wikidata.org';
const PTWIKI = 'pt.wikipedia.org';
const PAGEPILE_API = 'https://pagepile.toolforge.org/api.php';
const PRESETS_URL = 'presets.json';
// As consultas usam o formato clássico da API (formatversion=1), como sempre usaram.
const FV1 = { formatversion: '1' };

const status = (id) => (text) => {
	const el = $(id);
	if (el) el.textContent = text;
};
const setStatus = status('status');
const setStatusWiki = status('status-wiki');

/* ---------- API ---------- */

async function fetchUserContribs(host, username, ucstart, ucend, onProgress) {
	const contribs = [];
	const params = {
		...FV1,
		action: 'query',
		list: 'usercontribs',
		ucuser: username,
		uclimit: '500',
		ucdir: 'newer',
		ucprop: 'ids|title|timestamp|comment|parsedcomment|size|sizediff|flags',
		uselang: 'pt-br',
	};
	if (ucstart) params.ucstart = ucstart;
	if (ucend) params.ucend = ucend;
	await each(host, params, 'usercontribs', (batch) => {
		contribs.push(...batch);
		if (onProgress) onProgress(contribs.length);
	});
	return contribs;
}

const labelCache = new Map();
const getLabel = (qid) => labelCache.get(qid) || '';

async function fetchLabelsForQids(qids, onProgress) {
	const toFetch = [...new Set(qids)].filter((q) => QID_RE.test(q) && !labelCache.has(q));
	if (toFetch.length === 0) return;

	let done = 0;
	for (const chunk of chunkArray(toFetch, 50)) {
		let data;
		try {
			data = await api(WIKIDATA, { ...FV1, action: 'wbgetentities', ids: chunk.join('|'), props: 'labels', languages: 'pt-br|pt', languagefallback: '1' });
		} catch (err) {
			console.error('Erro ao buscar rótulos:', err);
			chunk.forEach((qid) => labelCache.set(qid, ''));
			done += chunk.length;
			if (onProgress) onProgress(done, toFetch.length);
			continue;
		}

		const missing = [];
		for (const qid of chunk) {
			const entity = data.entities && data.entities[qid];
			if (!entity || entity.missing !== undefined) {
				labelCache.set(qid, '');
				continue;
			}
			const labels = entity.labels || {};
			const label = (labels['pt-br'] && labels['pt-br'].value) || (labels.pt && labels.pt.value) || '';
			if (label) labelCache.set(qid, label);
			else missing.push(qid);
		}

		// Sem rótulo em português: usa o primeiro rótulo disponível.
		if (missing.length) {
			try {
				const dataAll = await api(WIKIDATA, { ...FV1, action: 'wbgetentities', ids: missing.join('|'), props: 'labels' });
				for (const qid of missing) {
					const entity = dataAll.entities && dataAll.entities[qid];
					const labels = entity && entity.labels;
					const first = labels ? Object.values(labels)[0] : null;
					labelCache.set(qid, first ? first.value : '');
				}
			} catch (err) {
				console.error('Erro ao buscar rótulos originais:', err);
				missing.forEach((qid) => labelCache.set(qid, ''));
			}
		}

		done += chunk.length;
		if (onProgress) onProgress(done, toFetch.length);
	}
}

async function fetchPagePile(id) {
	const params = new URLSearchParams({ id, action: 'get_data', doit: '1', format: 'json' });
	const res = await fetch(`${PAGEPILE_API}?${params}`);
	if (!res.ok) throw new Error(`Erro HTTP ${res.status}`);
	const data = await res.json();
	if (!data || !Array.isArray(data.pages)) throw new Error('Resposta inválida do PagePile.');
	return data;
}

function getReadableComment(c) {
	if (c.parsedcomment) {
		const doc = new DOMParser().parseFromString(c.parsedcomment, 'text/html');
		const text = (doc.body.textContent || '').trim();
		if (text) return text;
	}
	return c.comment || '';
}

/* O SheetJS (~880 KB) só é baixado na hora de gerar a planilha. Leva o mesmo
   ?v= deste módulo, para acompanhar o cache versionado. */
let xlsxReady = null;
function loadXlsx() {
	if (window.XLSX) return Promise.resolve();
	xlsxReady ||= new Promise((resolve, reject) => {
		const script = document.createElement('script');
		script.src = new URL(`../vendor/xlsx-0.18.5.full.min.js${new URL(import.meta.url).search}`, import.meta.url).href;
		script.onload = () => resolve();
		script.onerror = () => {
			xlsxReady = null;
			reject(new Error('Não foi possível carregar o gerador de planilhas.'));
		};
		document.head.appendChild(script);
	});
	return xlsxReady;
}

/* ---------- abas ---------- */

const pagepile = { consulta: [], wiki: [] };

const TABS = {
	consulta: {
		ids: { csv: 'csv-input', label: 'file-label', text: 'input-text', start: 'date-start', end: 'date-end', process: 'process-btn', pileId: 'pagepile-id', pileBtn: 'pagepile-load-btn' },
		setStatus,
		host: WIKIDATA,
		wiki: 'wikidatawiki',
		async process(usernames, ucstart, ucend) {
			const qids = parseLines($('qid-text').value).map((q) => q.toUpperCase());
			const parcial = $('parcial-text').value.trim();
			const rows = await collect(this, usernames, ucstart, ucend, (c, usuario) =>
				wikidataRow(c, { usuario, parcial, qids, resumo: getReadableComment(c) }));
			if (!rows) return;

			const lookup = new Set();
			rows.forEach((r) => {
				if (QID_RE.test(r.entidade)) lookup.add(r.entidade);
				if (r.qidsDestacados) r.qidsDestacados.split(', ').forEach((q) => q && lookup.add(q));
				if (r.pidsDestacados) r.pidsDestacados.split(', ').forEach((p) => p && lookup.add(p));
			});
			pagepile.consulta.forEach((q) => lookup.add(q));

			if (lookup.size) {
				await fetchLabelsForQids([...lookup], (done, total) => setStatus(`Buscando rótulos dos itens... ${done}/${total}`));
			}
			rows.forEach((r) => finishWikidataRow(r, getLabel));

			setStatus(`Gerando planilha com ${rows.length} contribuições...`);
			await loadXlsx();
			exportToXlsx(rows, qids.some((q) => q.startsWith('Q')), qids.some((q) => q.startsWith('P')), pagepile.consulta);
			setStatus(`Concluído. ${rows.length} contribuições exportadas.`);
		},
		onPile(data, id) {
			if (data.wiki && data.wiki !== this.wiki) {
				setStatus(`Aviso: o PagePile #${id} é do wiki "${data.wiki}", não do Wikidata. Os itens podem não ser QIDs/PIDs válidos.`);
			}
			const items = data.pages.filter((p) => QID_RE.test(p));
			if (items.length === 0) {
				pagepile.consulta = [];
				setStatus(`Nenhum QID/PID válido encontrado no PagePile #${id}.`);
				return;
			}
			pagepile.consulta = items;
			const ignored = data.pages.length - items.length;
			setStatus(
				ignored > 0
					? `PagePile #${id} carregado: ${items.length} QIDs/PIDs (${ignored} item(ns) ignorado(s) por não estar no formato Q/P). Eles gerarão uma aba própria na planilha final.`
					: `PagePile #${id} carregado: ${items.length} QIDs/PIDs. Eles gerarão uma aba própria na planilha final.`,
			);
		},
	},
	wiki: {
		ids: { csv: 'csv-input-wiki', label: 'file-label-wiki', text: 'input-text-wiki', start: 'date-start-wiki', end: 'date-end-wiki', process: 'process-btn-wiki', pileId: 'pagepile-id-wiki', pileBtn: 'pagepile-load-btn-wiki' },
		setStatus: setStatusWiki,
		host: PTWIKI,
		wiki: 'ptwiki',
		async process(usernames, ucstart, ucend) {
			const articles = parseLines($('article-text').value);
			const rows = await collect(this, usernames, ucstart, ucend, (c, usuario) => wikiRow(c, { usuario, articles }));
			if (!rows) return;
			setStatusWiki(`Gerando planilha com ${rows.length} contribuições...`);
			await loadXlsx();
			exportToXlsxWiki(rows, articles.length > 0, pagepile.wiki);
			setStatusWiki(`Concluído. ${rows.length} contribuições exportadas.`);
		},
		onPile(data, id) {
			if (data.wiki && data.wiki !== this.wiki) {
				setStatusWiki(`Aviso: o PagePile #${id} é do wiki "${data.wiki}", não da Wikipédia em português. Os títulos podem não corresponder.`);
			}
			if (data.pages.length === 0) {
				pagepile.wiki = [];
				setStatusWiki(`Nenhum título encontrado no PagePile #${id}.`);
				return;
			}
			pagepile.wiki = data.pages;
			setStatusWiki(`PagePile #${id} carregado: ${data.pages.length} artigos. Eles gerarão uma aba própria na planilha final.`);
		},
	},
};

/* Consulta as contribuições de cada conta; devolve as linhas ou null se não houver nenhuma. */
async function collect(tab, usernames, ucstart, ucend, toRow) {
	const rows = [];
	for (let i = 0; i < usernames.length; i++) {
		const username = usernames[i];
		tab.setStatus(`Consultando ${username} (${i + 1}/${usernames.length})...`);
		let contribs;
		try {
			contribs = await fetchUserContribs(tab.host, username, ucstart, ucend, (count) => {
				tab.setStatus(`Consultando ${username} (${i + 1}/${usernames.length})... ${count} edições encontradas`);
			});
		} catch (err) {
			console.error(err);
			tab.setStatus(`Erro ao consultar ${username}, pulando...`);
			continue;
		}
		for (const c of contribs) rows.push(toRow(c, username));
	}
	if (rows.length === 0) {
		tab.setStatus('Nenhuma contribuição encontrada no período.');
		return null;
	}
	return rows;
}

function bindTab(tab) {
	const { ids } = tab;

	$(ids.csv).addEventListener('change', (e) => {
		const file = e.target.files[0];
		const label = $(ids.label);
		if (!file) {
			label.innerHTML = 'Escolher arquivo CSV com coluna <code>username</code>';
			label.classList.remove('has-file');
			return;
		}
		label.textContent = `✓ ${file.name}`;
		label.classList.add('has-file');
		Papa.parse(file, {
			header: true,
			skipEmptyLines: true,
			complete(results) {
				const textarea = $(ids.text);
				textarea.value = results.data.map((row) => row.username).filter(Boolean).join('\n');
				textarea.style.height = 'auto';
			},
			error(err) {
				console.error('Erro ao processar CSV:', err);
				tab.setStatus('Não foi possível processar o arquivo CSV.');
			},
		});
	});

	const btn = $(ids.process);
	btn.addEventListener('click', async () => {
		const usernames = parseLines($(ids.text).value);
		if (usernames.length === 0) {
			tab.setStatus('Adicione ao menos um usuário.');
			return;
		}
		btn.disabled = true;
		btn.textContent = 'Processando...';
		try {
			await tab.process(usernames, toISODate($(ids.start).value, false), toISODate($(ids.end).value, true));
		} catch (err) {
			console.error(err);
			tab.setStatus(err.message);
		} finally {
			btn.disabled = false;
			btn.textContent = 'Processar';
		}
	});

	const pileBtn = $(ids.pileBtn);
	pileBtn.addEventListener('click', async () => {
		const id = $(ids.pileId).value.trim();
		if (!id) {
			tab.setStatus('Informe o ID do PagePile.');
			return;
		}
		pileBtn.disabled = true;
		const originalText = pileBtn.textContent;
		pileBtn.textContent = 'Carregando...';
		tab.setStatus(`Buscando PagePile #${id}...`);
		try {
			tab.onPile(await fetchPagePile(id), id);
		} catch (err) {
			console.error('Erro ao buscar PagePile:', err);
			tab.setStatus(`Erro ao buscar PagePile #${id}.`);
		} finally {
			pileBtn.disabled = false;
			pileBtn.textContent = originalText;
		}
	});
	// Enter no campo do PagePile carrega, como o botão ao lado.
	$(ids.pileId).addEventListener('keydown', (e) => {
		if (e.key !== 'Enter') return;
		e.preventDefault();
		if (!pileBtn.disabled) pileBtn.click();
	});
}

/* ---------- conjuntos predefinidos ---------- */

function populatePresetSelect(select, eventos, field) {
	eventos
		.filter((evento) => Array.isArray(evento[field]) && evento[field].length)
		.forEach((evento) => {
			const opt = document.createElement('option');
			opt.value = evento.id;
			opt.textContent = evento.nome;
			opt.dataset.itens = JSON.stringify(evento[field]);
			select.appendChild(opt);
		});
}

async function loadPresets() {
	try {
		const res = await fetch(PRESETS_URL);
		if (!res.ok) throw new Error(`Erro HTTP ${res.status}`);
		const eventos = (await res.json()).eventos || [];
		populatePresetSelect($('qid-preset-select'), eventos, 'qids');
		populatePresetSelect($('article-preset-select'), eventos, 'artigos');
	} catch (err) {
		console.error(`Erro ao carregar conjuntos predefinidos (${PRESETS_URL}):`, err);
		setStatus('Não foi possível carregar os conjuntos predefinidos.');
		setStatusWiki('Não foi possível carregar os conjuntos predefinidos.');
	}
}

function bindPreset(selectId, textareaId, tab, noun) {
	const select = $(selectId);
	select.addEventListener('change', () => {
		const opt = select.selectedOptions[0];
		if (!opt || !opt.dataset.itens) return;
		const itens = JSON.parse(opt.dataset.itens);
		$(textareaId).value = itens.join('\n');
		tab.setStatus(`Conjunto "${opt.textContent}" aplicado (${itens.length} ${noun}).`);
	});
}

/* ---------- início ---------- */

function switchTab(tabname) {
	document.querySelectorAll('.tab-pane').forEach((pane) => {
		pane.style.display = 'none';
		pane.classList.remove('active');
	});
	document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => b.classList.remove('active'));
	const pane = $(`tab-${tabname}`);
	const b = $(`tablink-${tabname}`);
	if (pane) {
		pane.style.display = 'block';
		pane.classList.add('active');
	}
	if (b) b.classList.add('active');
}

// Datas no fuso local (valueAsDate usaria UTC e, à noite, já marcaria amanhã).
const localYmd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const start = new Date();
const end = new Date(start);
end.setDate(end.getDate() + 6);
for (const id of ['date-start', 'date-start-wiki']) $(id).value = localYmd(start);
for (const id of ['date-end', 'date-end-wiki']) $(id).value = localYmd(end);

bindTab(TABS.consulta);
bindTab(TABS.wiki);
bindPreset('qid-preset-select', 'qid-text', TABS.consulta, 'QIDs/PIDs');
bindPreset('article-preset-select', 'article-text', TABS.wiki, 'artigos');
initTabs($('tabby'), (tab) => switchTab(tab.dataset.tab));
for (const list of document.querySelectorAll('#about-panel-wrap [role="tablist"]')) initTabs(list, () => {});
loadPresets();
