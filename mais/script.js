document.getElementById('csv-input').addEventListener('change', function (e) {
	const file = e.target.files[0];
	const label = document.getElementById('file-label');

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
		complete: function (results) {
			const usernames = results.data
				.map(row => row.username)
				.filter(Boolean);

			const textarea = document.getElementById('input-text');
			textarea.value = usernames.join('\n');
			textarea.style.height = 'auto';

		},
		error: function (err) {
			console.error('Erro ao processar CSV:', err);
			setStatus('Não foi possível processar o arquivo CSV.');
		}
	});
});

document.getElementById('csv-input-wiki').addEventListener('change', function (e) {
	const file = e.target.files[0];
	const label = document.getElementById('file-label-wiki');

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
		complete: function (results) {
			const usernames = results.data
				.map(row => row.username)
				.filter(Boolean);

			const textarea = document.getElementById('input-text-wiki');
			textarea.value = usernames.join('\n');
			textarea.style.height = 'auto';

		},
		error: function (err) {
			console.error('Erro ao processar CSV:', err);
			setStatusWiki('Não foi possível processar o arquivo CSV.');
		}
	});
});

function parseLines(value) {
	return value
		.split('\n')
		.map(line => line.trim())
		.filter(Boolean);
}

function setStatus(text) {
	const status = document.getElementById('status');
	if (status) status.textContent = text;
}

function setStatusWiki(text) {
	const status = document.getElementById('status-wiki');
	if (status) status.textContent = text;
}

function toISODate(dateStr, endOfDay) {
	if (!dateStr) return null;
	return endOfDay ? `${dateStr}T23:59:59Z` : `${dateStr}T00:00:00Z`;
}

const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const WIKIPEDIA_API = 'https://pt.wikipedia.org/w/api.php';

async function fetchUserContribs(apiUrl, username, ucstart, ucend, onProgress) {
	let contribs = [];
	let uccontinue = null;

	do {
		const params = new URLSearchParams({
			action: 'query',
			list: 'usercontribs',
			ucuser: username,
			uclimit: '500',
			ucdir: 'newer',
			ucprop: 'ids|title|timestamp|comment|parsedcomment|size|sizediff|flags',
			uselang: 'pt-br',
			format: 'json',
			origin: '*'
		});

		if (ucstart) params.set('ucstart', ucstart);
		if (ucend) params.set('ucend', ucend);
		if (uccontinue) params.set('uccontinue', uccontinue);

		const res = await fetch(`${apiUrl}?${params.toString()}`);
		if (!res.ok) throw new Error(`Erro HTTP ${res.status} para ${username}`);

		const data = await res.json();

		if (data.error) {
			throw new Error(`Erro da API para ${username}: ${data.error.info || data.error.code}`);
		}

		const batch = (data.query && data.query.usercontribs) || [];
		contribs = contribs.concat(batch);

		uccontinue = data.continue ? data.continue.uccontinue : null;

		if (onProgress) onProgress(contribs.length);

	} while (uccontinue);

	return contribs;
}

function findQids(title, comment, qids) {
	const matches = new Set();

	qids.forEach(qid => {
		if (title && title.toUpperCase() === qid) {
			matches.add(qid);
			return;
		}
		if (comment) {
			const re = new RegExp(`\\b${qid}\\b`, 'i');
			if (re.test(comment)) matches.add(qid);
		}
	});

	return [...matches];
}

function normalizeTitle(t) {
	return (t || '').trim().toLowerCase().replace(/_/g, ' ');
}

function findArticles(contribTitle, comment, articles) {
	const normTitle = normalizeTitle(contribTitle);
	return articles.filter(article => {
		const normArticle = normalizeTitle(article);
		if (normTitle === normArticle) return true;
		if (!comment) return false;
		const escaped = normArticle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const re = new RegExp(`\\b${escaped}\\b`, 'i');
		return re.test(comment);
	});
}

const QID_RE = /^[PQ]\d+$/;
const labelCache = new Map();

const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function formatWikiDate(timestamp) {
	const datePart = (timestamp || '').split('T')[0];
	const [year, month, day] = datePart.split('-').map(Number);
	if (!year || !month || !day) return '';
	return `${day} de ${MONTH_NAMES[month - 1]} de ${year}`;
}

function formatWikiTime(timestamp) {
	const timePart = (timestamp || '').split('T')[1] || '';
	return timePart.slice(0, 5);
}

function parsedCommentToText(html) {
	if (!html) return '';
	const doc = new DOMParser().parseFromString(html, 'text/html');
	return (doc.body.textContent || '').trim();
}

function getReadableComment(c) {
	return parsedCommentToText(c.parsedcomment) || c.comment || '';
}

function extractTipoEdicao(comment) {
	if (!comment) return '';
	const idx = comment.indexOf(':');
	const tipo = idx === -1 ? comment : comment.slice(0, idx);
	return `‎${tipo}`;
}

function getLabel(qid) {
	return labelCache.get(qid) || '';
}

function chunkArray(arr, size) {
	const out = [];
	for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
	return out;
}

async function fetchLabelsForQids(qids, onProgress) {
	const toFetch = [...new Set(qids)].filter(q => QID_RE.test(q) && !labelCache.has(q));
	if (toFetch.length === 0) return labelCache;

	const chunks = chunkArray(toFetch, 50);
	let done = 0;

	for (const chunk of chunks) {

		const params = new URLSearchParams({
			action: 'wbgetentities',
			ids: chunk.join('|'),
			props: 'labels',
			languages: 'pt-br|pt',
			languagefallback: '1',
			format: 'json',
			origin: '*'
		});

		let data;
		try {
			const res = await fetch(`${WIKIDATA_API}?${params.toString()}`);
			if (!res.ok) throw new Error(`Erro HTTP ${res.status}`);
			data = await res.json();
		} catch (err) {
			console.error('Erro ao buscar rótulos:', err);
			chunk.forEach(qid => labelCache.set(qid, ''));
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
			const label = (labels['pt-br'] && labels['pt-br'].value)
				|| (labels['pt'] && labels['pt'].value)
				|| '';

			if (label) {
				labelCache.set(qid, label);
			} else {
				missing.push(qid);
			}
		}

		if (missing.length) {
			const paramsAll = new URLSearchParams({
				action: 'wbgetentities',
				ids: missing.join('|'),
				props: 'labels',
				format: 'json',
				origin: '*'
			});

			try {
				const resAll = await fetch(`${WIKIDATA_API}?${paramsAll.toString()}`);
				if (!resAll.ok) throw new Error(`Erro HTTP ${resAll.status}`);
				const dataAll = await resAll.json();

				for (const qid of missing) {
					const entity = dataAll.entities && dataAll.entities[qid];
					const labels = entity && entity.labels;
					const first = labels ? Object.values(labels)[0] : null;
					labelCache.set(qid, first ? first.value : '');
				}
			} catch (err) {
				console.error('Erro ao buscar rótulos originais:', err);
				missing.forEach(qid => labelCache.set(qid, ''));
			}
		}

		done += chunk.length;
		if (onProgress) onProgress(done, toFetch.length);
	}

	return labelCache;
}

let pagepileQids = [];
let pagepileArticles = [];

document.getElementById('process-btn').addEventListener('click', async function () {
	const usernames = parseLines(document.getElementById('input-text').value);
	const qids = parseLines(document.getElementById('qid-text').value).map(q => q.toUpperCase());
	const parcial = document.getElementById('parcial-text').value.trim();

	const startDate = document.getElementById('date-start').value;
	const endDate = document.getElementById('date-end').value;

	if (usernames.length === 0) {
		setStatus('Adicione ao menos um usuário.');
		return;
	}

	const ucstart = toISODate(startDate, false);
	const ucend = toISODate(endDate, true);

	const btn = document.getElementById('process-btn');
	btn.disabled = true;
	btn.textContent = 'Processando...';

	const allRows = [];

	try {
		for (let i = 0; i < usernames.length; i++) {
			const username = usernames[i];
			setStatus(`Consultando ${username} (${i + 1}/${usernames.length})...`);

			let contribs;
			try {
				contribs = await fetchUserContribs(WIKIDATA_API, username, ucstart, ucend, count => {
					setStatus(`Consultando ${username} (${i + 1}/${usernames.length})... ${count} edições encontradas`);
				});
			} catch (err) {
				console.error(err);
				setStatus(`Erro ao consultar ${username}, pulando...`);
				continue;
			}

			for (const c of contribs) {
				const matchedQids = qids.length ? findQids(c.title, c.comment, qids) : [];

				const matchedQOnly = matchedQids.filter(q => q.startsWith('Q'));
				const matchedPOnly = matchedQids.filter(q => q.startsWith('P'));

				allRows.push({
					parcial: parcial,
					usuario: username,
					timestamp: c.timestamp,
					pagina: c.title,
					resumo: getReadableComment(c),
					sizediff: c.sizediff,
					qidsDestacados: matchedQOnly.join(', '),
					pidsDestacados: matchedPOnly.join(', '),
					tamanho: c.size,
					link: `https://www.wikidata.org/wiki/${encodeURIComponent(c.title)}`,
					linkDiff: `https://www.wikidata.org/wiki/${encodeURIComponent(c.title)}?diff=${c.revid}`
				});
			}
		}

		if (allRows.length === 0) {
			setStatus('Nenhuma contribuição encontrada no período.');
			return;
		}

		const qidsToLookup = new Set();
		allRows.forEach(r => {
			if (QID_RE.test(r.pagina)) qidsToLookup.add(r.pagina);
			if (r.qidsDestacados) {
				r.qidsDestacados.split(', ').forEach(q => q && qidsToLookup.add(q));
			}
			if (r.pidsDestacados) {
				r.pidsDestacados.split(', ').forEach(p => p && qidsToLookup.add(p));
			}
		});
		if (pagepileQids.length) {
			pagepileQids.forEach(q => qidsToLookup.add(q));
		}

		if (qidsToLookup.size) {
			await fetchLabelsForQids([...qidsToLookup], (done, total) => {
				setStatus(`Buscando rótulos dos itens... ${done}/${total}`);
			});
		}

		allRows.forEach(r => {
			r.paginaLabel = QID_RE.test(r.pagina) ? getLabel(r.pagina) : '';
			r.qidsDestacadosLabels = r.qidsDestacados
				? r.qidsDestacados.split(', ').map(q => `${getLabel(q) || '?'}`).join(', ')
				: '';
			r.pidsDestacadosLabels = r.pidsDestacados
				? r.pidsDestacados.split(', ').map(p => `${getLabel(p) || '?'}`).join(', ')
				: '';

			const pageDisplay = r.paginaLabel ? `${r.paginaLabel} (${r.pagina})` : r.pagina;
			const time = formatWikiTime(r.timestamp);
			const date = formatWikiDate(r.timestamp);
			const sign = r.sizediff >= 0 ? '+' : '';
			const markedComment = r.resumo ? `‎${r.resumo}` : '';

			r.dadoCompleto = `${time}${time}, ${date}diff hist ${sign}${r.sizediff} ${pageDisplay}${markedComment}`;
			r.descricaoEdicao = markedComment;
			r.tipoEdicao = extractTipoEdicao(r.resumo);
			r.positivo = r.sizediff > 0 ? r.sizediff : '';
			r.negativo = r.sizediff < 0 ? r.sizediff : '';
			r.data = date;
			r.qValue = r.pagina;
		});

		setStatus(`Gerando planilha com ${allRows.length} contribuições...`);
		exportToXlsx(
			allRows,
			qids.some(q => q.startsWith('Q')),
			qids.some(q => q.startsWith('P')),
			pagepileQids
		);
		setStatus(`Concluído. ${allRows.length} contribuições exportadas.`);

	} finally {
		btn.disabled = false;
		btn.textContent = 'Processar';
	}
});

document.getElementById('process-btn-wiki').addEventListener('click', async function () {
	const usernames = parseLines(document.getElementById('input-text-wiki').value);
	const articles = parseLines(document.getElementById('article-text').value);

	const startDate = document.getElementById('date-start-wiki').value;
	const endDate = document.getElementById('date-end-wiki').value;

	if (usernames.length === 0) {
		setStatusWiki('Adicione ao menos um usuário.');
		return;
	}

	const ucstart = toISODate(startDate, false);
	const ucend = toISODate(endDate, true);

	const btn = document.getElementById('process-btn-wiki');
	btn.disabled = true;
	btn.textContent = 'Processando...';

	const allRows = [];

	try {
		for (let i = 0; i < usernames.length; i++) {
			const username = usernames[i];
			setStatusWiki(`Consultando ${username} (${i + 1}/${usernames.length})...`);

			let contribs;
			try {
				contribs = await fetchUserContribs(WIKIPEDIA_API, username, ucstart, ucend, count => {
					setStatusWiki(`Consultando ${username} (${i + 1}/${usernames.length})... ${count} edições encontradas`);
				});
			} catch (err) {
				console.error(err);
				setStatusWiki(`Erro ao consultar ${username}, pulando...`);
				continue;
			}

			for (const c of contribs) {
				const matchedArticles = articles.length ? findArticles(c.title, c.comment, articles) : [];

				allRows.push({
					usuario: username,
					data: c.timestamp,
					pagina: c.title,
					resumo: c.comment || '',
					artigosDestacados: matchedArticles.join(', '),
					tamanho: c.size,
					diferenca: c.sizediff,
					criacao: c.new !== undefined ? 'Sim' : 'Não',
					link: `https://pt.wikipedia.org/wiki/${encodeURIComponent(c.title)}?diff=${c.revid}`
				});
			}
		}

		if (allRows.length === 0) {
			setStatusWiki('Nenhuma contribuição encontrada no período.');
			return;
		}

		setStatusWiki(`Gerando planilha com ${allRows.length} contribuições...`);
		exportToXlsxWiki(allRows, articles.length > 0, pagepileArticles);
		setStatusWiki(`Concluído. ${allRows.length} contribuições exportadas.`);

	} finally {
		btn.disabled = false;
		btn.textContent = 'Processar';
	}
});

function addHyperlinks(ws, headerName) {
	if (!ws['!ref']) return;
	const range = XLSX.utils.decode_range(ws['!ref']);

	let colIndex = -1;
	for (let c = range.s.c; c <= range.e.c; c++) {
		const headerCell = ws[XLSX.utils.encode_cell({ r: 0, c })];
		if (headerCell && headerCell.v === headerName) {
			colIndex = c;
			break;
		}
	}
	if (colIndex === -1) return;

	for (let r = range.s.r + 1; r <= range.e.r; r++) {
		const cell = ws[XLSX.utils.encode_cell({ r, c: colIndex })];
		if (cell && cell.v) {
			cell.l = { Target: cell.v };
		}
	}
}

function exportToXlsx(rows, hasQids, hasPids, pagepileQidsList) {
	const headerMap = {
		parcial: 'Parcial',
		usuario: 'Nome de usuário',
		dadoCompleto: 'Dado completo',
		descricaoEdicao: 'Descrição da edição',
		bytes: 'bytes',
		positivo: 'Positivo',
		negativo: 'Negativo',
		tipoEdicao: 'Tipo de edição',
		data: 'Data',
		qValue: 'Q_value',
		link: 'Link',
		linkDiff: 'Link do diff',
		considerada: 'Considerada?',
		geralHomenageada: 'Geral/Homenageada',
		declaracao: 'Declaração comum/selecionada'
	};

	const pagepileSet = new Set((pagepileQidsList || []).map(q => q.toUpperCase()));
	const isFromPagePile = r => pagepileSet.has((r.pagina || '').toUpperCase());

	const toSheetRow = r => ({
		[headerMap.parcial]: r.parcial,
		[headerMap.usuario]: r.usuario,
		[headerMap.dadoCompleto]: r.dadoCompleto,
		[headerMap.descricaoEdicao]: r.descricaoEdicao,
		[headerMap.bytes]: r.sizediff,
		[headerMap.positivo]: r.positivo,
		[headerMap.negativo]: r.negativo,
		[headerMap.tipoEdicao]: r.tipoEdicao,
		[headerMap.data]: r.data,
		[headerMap.qValue]: r.qValue,
		[headerMap.link]: r.link,
		[headerMap.linkDiff]: r.linkDiff,
		[headerMap.considerada]: '',
		[headerMap.geralHomenageada]: r.qidsDestacados ? 'Homenageada' : '',
		[headerMap.declaracao]: r.pidsDestacados ? 'Selecionada' : ''
	});

	const wb = XLSX.utils.book_new();
	const wsAll = XLSX.utils.json_to_sheet(rows.map(toSheetRow));
	addHyperlinks(wsAll, headerMap.link);
	addHyperlinks(wsAll, headerMap.linkDiff);
	XLSX.utils.book_append_sheet(wb, wsAll, 'Todas as contribuições');

	if (hasQids) {
		const highlightedQ = rows.filter(r => r.qidsDestacados);
		if (highlightedQ.length > 0) {
			const wsQ = XLSX.utils.json_to_sheet(highlightedQ.map(toSheetRow));
			addHyperlinks(wsQ, headerMap.link);
			addHyperlinks(wsQ, headerMap.linkDiff);
			XLSX.utils.book_append_sheet(wb, wsQ, 'Com QIDs destacados');
		}
	}

	if (hasPids) {
		const highlightedP = rows.filter(r => r.pidsDestacados);
		if (highlightedP.length > 0) {
			const wsP = XLSX.utils.json_to_sheet(highlightedP.map(toSheetRow));
			addHyperlinks(wsP, headerMap.link);
			addHyperlinks(wsP, headerMap.linkDiff);
			XLSX.utils.book_append_sheet(wb, wsP, 'Com PIDs destacados');
		}
	}

	if (pagepileQidsList && pagepileQidsList.length > 0) {
		const pagepileRows = rows.filter(isFromPagePile);
		if (pagepileRows.length > 0) {
			const wsPagePile = XLSX.utils.json_to_sheet(pagepileRows.map(toSheetRow));
			addHyperlinks(wsPagePile, headerMap.link);
			addHyperlinks(wsPagePile, headerMap.linkDiff);
			XLSX.utils.book_append_sheet(wb, wsPagePile, 'Itens do PagePile');
		}
	}

	const now = new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD no fuso local
	XLSX.writeFile(wb, `contribs-wikidata-${now}.xlsx`);
}

function exportToXlsxWiki(rows, hasArticles, pagepileArticlesList) {
	const headerMap = {
		usuario: 'Usuário',
		data: 'Data',
		pagina: 'Página',
		resumo: 'Resumo',
		artigosDestacados: 'Artigos destacados',
		tamanho: 'Tamanho (bytes)',
		diferenca: 'Diferença (bytes)',
		criacao: 'Página nova?',
		pagepile: 'PagePile',
		link: 'Link'
	};

	const normalizedSet = new Set((pagepileArticlesList || []).map(normalizeTitle));
	const isFromPagePile = r => normalizedSet.has(normalizeTitle(r.pagina));

	const toSheetRow = r => ({
		[headerMap.usuario]: r.usuario,
		[headerMap.data]: r.data,
		[headerMap.pagina]: r.pagina,
		[headerMap.resumo]: r.resumo,
		[headerMap.artigosDestacados]: r.artigosDestacados,
		[headerMap.tamanho]: r.tamanho,
		[headerMap.diferenca]: r.diferenca,
		[headerMap.criacao]: r.criacao,
		[headerMap.pagepile]: isFromPagePile(r) ? 'Sim' : 'Não',
		[headerMap.link]: r.link
	});

	const wb = XLSX.utils.book_new();
	const wsAll = XLSX.utils.json_to_sheet(rows.map(toSheetRow));
	XLSX.utils.book_append_sheet(wb, wsAll, 'Todas as contribuições');

	if (hasArticles) {
		const highlighted = rows.filter(r => r.artigosDestacados);
		if (highlighted.length > 0) {
			const wsHighlighted = XLSX.utils.json_to_sheet(highlighted.map(toSheetRow));
			XLSX.utils.book_append_sheet(wb, wsHighlighted, 'Com artigos destacados');
		}
	}

	if (pagepileArticlesList && pagepileArticlesList.length > 0) {
		const pagepileRows = rows.filter(isFromPagePile);
		if (pagepileRows.length > 0) {
			const wsPagePile = XLSX.utils.json_to_sheet(pagepileRows.map(toSheetRow));
			XLSX.utils.book_append_sheet(wb, wsPagePile, 'Itens do PagePile');
		}
	}

	const now = new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD no fuso local
	XLSX.writeFile(wb, `contribs-wikipedia-${now}.xlsx`);
}

function switchTab(tabname) {
	document.querySelectorAll('.tab-pane').forEach(function (pane) {
		pane.style.display = 'none';
		pane.classList.remove('active');
	});
	document.querySelectorAll('.tab-btn[data-tab]').forEach(function (btn) {
		btn.classList.remove('active');
	});

	var pane = document.getElementById('tab-' + tabname);
	var btn = document.getElementById('tablink-' + tabname);
	if (pane) {
		pane.style.display = 'block';
		pane.classList.add('active');
	}
	if (btn) btn.classList.add('active');
}

document.addEventListener('DOMContentLoaded', function () {
	document.querySelectorAll('.tab-btn[data-tab]').forEach(function (btn) {
		btn.addEventListener('click', function () {
			switchTab(btn.dataset.tab);
		});
	});
});

const PRESETS_URL = 'presets.json';
let presetsCache = null;

async function fetchPresets() {
	if (presetsCache) return presetsCache;

	const res = await fetch(PRESETS_URL);
	if (!res.ok) throw new Error(`Erro HTTP ${res.status}`);
	const data = await res.json();
	presetsCache = data.eventos || [];
	return presetsCache;
}

function populatePresetSelect(select, eventos, field) {
	eventos
		.filter(evento => Array.isArray(evento[field]) && evento[field].length)
		.forEach(evento => {
			const opt = document.createElement('option');
			opt.value = evento.id;
			opt.textContent = evento.nome;
			opt.dataset.itens = JSON.stringify(evento[field]);
			select.appendChild(opt);
		});
}

async function loadPresets() {
	const qidSelect = document.getElementById('qid-preset-select');
	const articleSelect = document.getElementById('article-preset-select');

	try {
		const eventos = await fetchPresets();

		if (qidSelect) populatePresetSelect(qidSelect, eventos, 'qids');
		if (articleSelect) populatePresetSelect(articleSelect, eventos, 'artigos');
	} catch (err) {
		console.error(`Erro ao carregar conjuntos predefinidos (${PRESETS_URL}):`, err);
		setStatus('Não foi possível carregar os conjuntos predefinidos.');
		setStatusWiki('Não foi possível carregar os conjuntos predefinidos.');
	}
}

document.addEventListener('DOMContentLoaded', function () {
	loadPresets();

	const qidSelect = document.getElementById('qid-preset-select');
	if (qidSelect) {
		qidSelect.addEventListener('change', function () {
			const opt = qidSelect.selectedOptions[0];
			const textarea = document.getElementById('qid-text');

			if (!opt || !opt.dataset.itens) return;

			const itens = JSON.parse(opt.dataset.itens);
			textarea.value = itens.join('\n');
			setStatus(`Conjunto "${opt.textContent}" aplicado (${itens.length} QIDs/PIDs).`);
		});
	}

	const articleSelect = document.getElementById('article-preset-select');
	if (articleSelect) {
		articleSelect.addEventListener('change', function () {
			const opt = articleSelect.selectedOptions[0];
			const textarea = document.getElementById('article-text');

			if (!opt || !opt.dataset.itens) return;

			const itens = JSON.parse(opt.dataset.itens);
			textarea.value = itens.join('\n');
			setStatusWiki(`Conjunto "${opt.textContent}" aplicado (${itens.length} artigos).`);
		});
	}
});

const PAGEPILE_API = 'https://pagepile.toolforge.org/api.php';

async function fetchPagePile(id) {
	const params = new URLSearchParams({
		id: id,
		action: 'get_data',
		doit: '1',
		format: 'json'
	});

	const res = await fetch(`${PAGEPILE_API}?${params.toString()}`);
	if (!res.ok) throw new Error(`Erro HTTP ${res.status}`);

	const data = await res.json();
	if (!data || !Array.isArray(data.pages)) {
		throw new Error('Resposta inválida do PagePile.');
	}

	return data;
}

document.addEventListener('DOMContentLoaded', function () {

	const pagepileBtn = document.getElementById('pagepile-load-btn');
	if (pagepileBtn) {
		pagepileBtn.addEventListener('click', async function () {
			const idInput = document.getElementById('pagepile-id');
			const id = idInput ? idInput.value.trim() : '';

			if (!id) {
				setStatus('Informe o ID do PagePile.');
				return;
			}

			pagepileBtn.disabled = true;
			const originalText = pagepileBtn.textContent;
			pagepileBtn.textContent = 'Carregando...';
			setStatus(`Buscando PagePile #${id}...`);

			try {
				const data = await fetchPagePile(id);

				if (data.wiki && data.wiki !== 'wikidatawiki') {
					setStatus(`Aviso: o PagePile #${id} é do wiki "${data.wiki}", não do Wikidata. Os itens podem não ser QIDs/PIDs válidos.`);
				}

				const items = data.pages.filter(p => QID_RE.test(p));

				if (items.length === 0) {
					pagepileQids = [];
					setStatus(`Nenhum QID/PID válido encontrado no PagePile #${id}.`);
					return;
				}

				pagepileQids = items;

				const ignored = data.pages.length - items.length;
				setStatus(
					ignored > 0
						? `PagePile #${id} carregado: ${items.length} QIDs/PIDs (${ignored} item(ns) ignorado(s) por não estar no formato Q/P). Eles gerarão uma aba própria na planilha final.`
						: `PagePile #${id} carregado: ${items.length} QIDs/PIDs. Eles gerarão uma aba própria na planilha final.`
				);
			} catch (err) {
				console.error('Erro ao buscar PagePile:', err);
				setStatus(`Erro ao buscar PagePile #${id}.`);
			} finally {
				pagepileBtn.disabled = false;
				pagepileBtn.textContent = originalText;
			}
		});
	}

	const pagepileBtnWiki = document.getElementById('pagepile-load-btn-wiki');
	if (pagepileBtnWiki) {
		pagepileBtnWiki.addEventListener('click', async function () {
			const idInput = document.getElementById('pagepile-id-wiki');
			const id = idInput ? idInput.value.trim() : '';

			if (!id) {
				setStatusWiki('Informe o ID do PagePile.');
				return;
			}

			pagepileBtnWiki.disabled = true;
			const originalText = pagepileBtnWiki.textContent;
			pagepileBtnWiki.textContent = 'Carregando...';
			setStatusWiki(`Buscando PagePile #${id}...`);

			try {
				const data = await fetchPagePile(id);

				if (data.wiki && data.wiki !== 'ptwiki') {
					setStatusWiki(`Aviso: o PagePile #${id} é do wiki "${data.wiki}", não da Wikipédia em português. Os títulos podem não corresponder.`);
				}

				if (data.pages.length === 0) {
					pagepileArticles = [];
					setStatusWiki(`Nenhum título encontrado no PagePile #${id}.`);
					return;
				}

				pagepileArticles = data.pages;
				setStatusWiki(`PagePile #${id} carregado: ${data.pages.length} artigos. Eles gerarão uma aba própria na planilha final.`);
			} catch (err) {
				console.error('Erro ao buscar PagePile:', err);
				setStatusWiki(`Erro ao buscar PagePile #${id}.`);
			} finally {
				pagepileBtnWiki.disabled = false;
				pagepileBtnWiki.textContent = originalText;
			}
		});
	}
});
// Enter no campo do PagePile carrega, como o botão ao lado.
[['pagepile-id', 'pagepile-load-btn'], ['pagepile-id-wiki', 'pagepile-load-btn-wiki']].forEach(function (pair) {
	var input = document.getElementById(pair[0]);
	if (!input) return;
	input.addEventListener('keydown', function (e) {
		if (e.key !== 'Enter') return;
		e.preventDefault();
		var btn = document.getElementById(pair[1]);
		if (btn && !btn.disabled) btn.click();
	});
});
