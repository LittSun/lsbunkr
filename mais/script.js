document.getElementById('csv-input').addEventListener('change', function (e) {
	const file = e.target.files[0];
	const label = document.getElementById('file-label');

	if (!file) {
		label.textContent = 'Escolher arquivo CSV com coluna \'username\'';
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
			textarea.style.height = textarea.scrollHeight + 'px';
		},
		error: function (err) {
			console.error('Erro ao processar CSV:', err);
			setStatus('Não foi possível processar o arquivo CSV.');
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

function toISODate(dateStr, endOfDay) {
	if (!dateStr) return null;
	return endOfDay ? `${dateStr}T23:59:59Z` : `${dateStr}T00:00:00Z`;
}

const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';

async function fetchUserContribs(username, ucstart, ucend, onProgress) {
	let contribs = [];
	let uccontinue = null;

	do {
		const params = new URLSearchParams({
			action: 'query',
			list: 'usercontribs',
			ucuser: username,
			uclimit: '500',
			ucdir: 'newer',
			ucprop: 'ids|title|timestamp|comment|size',
			format: 'json',
			origin: '*'
		});

		if (ucstart) params.set('ucstart', ucstart);
		if (ucend) params.set('ucend', ucend);
		if (uccontinue) params.set('uccontinue', uccontinue);

		const res = await fetch(`${WIKIDATA_API}?${params.toString()}`);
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

function findQids(text, qids) {
	if (!text) return [];
	return qids.filter(qid => {
		const re = new RegExp(`\\b${qid}\\b`, 'i');
		return re.test(text);
	});
}

const QID_RE = /^Q\d+$/;
const labelCache = new Map();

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

document.getElementById('process-btn').addEventListener('click', async function () {
	const usernames = parseLines(document.getElementById('input-text').value);
	const qids = parseLines(document.getElementById('qid-text').value).map(q => q.toUpperCase());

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
				contribs = await fetchUserContribs(username, ucstart, ucend, count => {
					setStatus(`Consultando ${username} (${i + 1}/${usernames.length})... ${count} edições encontradas`);
				});
			} catch (err) {
				console.error(err);
				setStatus(`Erro ao consultar ${username}, pulando...`);
				continue;
			}

			for (const c of contribs) {
				const matchedQids = qids.length ? findQids(c.comment, qids) : [];

				allRows.push({
					usuario: username,
					data: c.timestamp,
					pagina: c.title,
					resumo: c.comment || '',
					qidsDestacados: matchedQids.join(', '),
					tamanho: c.size,
					link: `https://www.wikidata.org/wiki/${encodeURIComponent(c.title)}?diff=${c.revid}`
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
		});

		if (qidsToLookup.size) {
			await fetchLabelsForQids([...qidsToLookup], (done, total) => {
				setStatus(`Buscando rótulos dos itens... ${done}/${total}`);
			});
		}

		allRows.forEach(r => {
			r.paginaLabel = QID_RE.test(r.pagina) ? getLabel(r.pagina) : '';
			r.qidsDestacadosLabels = r.qidsDestacados
				? r.qidsDestacados.split(', ').map(q => `${q} (${getLabel(q) || '?'})`).join(', ')
				: '';
		});

		setStatus(`Gerando planilha com ${allRows.length} contribuições...`);
		exportToXlsx(allRows, qids.length > 0);
		setStatus(`Concluído. ${allRows.length} contribuições exportadas.`);

	} finally {
		btn.disabled = false;
		btn.textContent = 'Processar';
	}
});

function exportToXlsx(rows, hasQids) {
	const headerMap = {
		usuario: 'Usuário',
		data: 'Data',
		pagina: 'Página (QID)',
		paginaLabel: 'Rótulo da página',
		resumo: 'Resumo',
		qidsDestacados: 'QIDs destacados',
		qidsDestacadosLabels: 'QIDs destacados (rótulos)',
		tamanho: 'Tamanho (bytes)',
		link: 'Link'
	};

	const toSheetRow = r => ({
		[headerMap.usuario]: r.usuario,
		[headerMap.data]: r.data,
		[headerMap.pagina]: r.pagina,
		[headerMap.paginaLabel]: r.paginaLabel,
		[headerMap.resumo]: r.resumo,
		[headerMap.qidsDestacados]: r.qidsDestacados,
		[headerMap.qidsDestacadosLabels]: r.qidsDestacadosLabels,
		[headerMap.tamanho]: r.tamanho,
		[headerMap.link]: r.link
	});

	const wb = XLSX.utils.book_new();
	const wsAll = XLSX.utils.json_to_sheet(rows.map(toSheetRow));
	XLSX.utils.book_append_sheet(wb, wsAll, 'Todas as contribuições');

	if (hasQids) {
		const highlighted = rows.filter(r => r.qidsDestacados);
		if (highlighted.length > 0) {
			const wsHighlighted = XLSX.utils.json_to_sheet(highlighted.map(toSheetRow));
			XLSX.utils.book_append_sheet(wb, wsHighlighted, 'Com QIDs destacados');
		}
	}

	const now = new Date().toISOString().slice(0, 10);
	XLSX.writeFile(wb, `contribs-wikidata-${now}.xlsx`);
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