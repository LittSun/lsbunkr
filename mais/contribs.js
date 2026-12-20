/* Mais+ — regras de negócio sem DOM (testadas em tests/unit/mais.test.mjs). */

export const QID_RE = /^[PQ]\d+$/;

export const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function parseLines(value) {
	return value
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
}

/* Limites do período enviados à API. Atenção: as datas são tratadas em UTC
   (comportamento original, mantido até a organização confirmar o fuso das regras). */
export function toISODate(dateStr, endOfDay) {
	if (!dateStr) return null;
	return endOfDay ? `${dateStr}T23:59:59Z` : `${dateStr}T00:00:00Z`;
}

/* No Wikidata, itens vêm como "Q123", mas propriedades vêm como "Property:P123". */
export function entityId(title) {
	return (title || '').replace(/^Property:/, '');
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function findQids(title, comment, qids) {
	const matches = new Set();
	const id = entityId(title).toUpperCase();

	qids.forEach((qid) => {
		if (id && id === qid) {
			matches.add(qid);
			return;
		}
		if (comment) {
			const re = new RegExp(`\\b${escapeRegExp(qid)}\\b`, 'i');
			if (re.test(comment)) matches.add(qid);
		}
	});

	return [...matches];
}

export function normalizeTitle(t) {
	return (t || '').trim().toLowerCase().replace(/_/g, ' ');
}

export function findArticles(contribTitle, comment, articles) {
	const normTitle = normalizeTitle(contribTitle);
	return articles.filter((article) => {
		const normArticle = normalizeTitle(article);
		if (normTitle === normArticle) return true;
		if (!comment) return false;
		const re = new RegExp(`\\b${escapeRegExp(normArticle)}\\b`, 'i');
		return re.test(comment);
	});
}

export function formatWikiDate(timestamp) {
	const datePart = (timestamp || '').split('T')[0];
	const [year, month, day] = datePart.split('-').map(Number);
	if (!year || !month || !day) return '';
	return `${day} de ${MONTH_NAMES[month - 1]} de ${year}`;
}

export function formatWikiTime(timestamp) {
	const timePart = (timestamp || '').split('T')[1] || '';
	return timePart.slice(0, 5);
}

export function extractTipoEdicao(comment) {
	if (!comment) return '';
	const idx = comment.indexOf(':');
	const tipo = idx === -1 ? comment : comment.slice(0, idx);
	return `‎${tipo}`;
}

export function chunkArray(arr, size) {
	const out = [];
	for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
	return out;
}

/* Linha da aba Wikidata, antes dos rótulos. `resumo` é o resumo já legível. */
export function wikidataRow(c, { usuario, parcial, qids, resumo }) {
	const matched = qids.length ? findQids(c.title, c.comment, qids) : [];
	return {
		parcial,
		usuario,
		timestamp: c.timestamp,
		pagina: c.title,
		entidade: entityId(c.title),
		resumo,
		sizediff: c.sizediff,
		qidsDestacados: matched.filter((q) => q.startsWith('Q')).join(', '),
		pidsDestacados: matched.filter((q) => q.startsWith('P')).join(', '),
		tamanho: c.size,
		link: `https://www.wikidata.org/wiki/${encodeURIComponent(c.title)}`,
		linkDiff: `https://www.wikidata.org/wiki/${encodeURIComponent(c.title)}?diff=${c.revid}`,
	};
}

/* Completa a linha com os rótulos e as colunas derivadas da planilha. */
export function finishWikidataRow(r, getLabel) {
	const isEntity = QID_RE.test(r.entidade);
	r.paginaLabel = isEntity ? getLabel(r.entidade) : '';
	r.qidsDestacadosLabels = r.qidsDestacados ? r.qidsDestacados.split(', ').map((q) => `${getLabel(q) || '?'}`).join(', ') : '';
	r.pidsDestacadosLabels = r.pidsDestacados ? r.pidsDestacados.split(', ').map((p) => `${getLabel(p) || '?'}`).join(', ') : '';

	const pageDisplay = r.paginaLabel ? `${r.paginaLabel} (${r.entidade})` : r.pagina;
	const time = formatWikiTime(r.timestamp);
	const date = formatWikiDate(r.timestamp);
	const sign = r.sizediff >= 0 ? '+' : '';
	const markedComment = r.resumo ? `‎${r.resumo}` : '';

	// A hora aparece duas vezes de propósito? (formato herdado; ver o relatório de auditoria)
	r.dadoCompleto = `${time}${time}, ${date}diff hist ${sign}${r.sizediff} ${pageDisplay}${markedComment}`;
	r.descricaoEdicao = markedComment;
	r.tipoEdicao = extractTipoEdicao(r.resumo);
	r.positivo = r.sizediff > 0 ? r.sizediff : '';
	r.negativo = r.sizediff < 0 ? r.sizediff : '';
	r.data = date;
	r.qValue = isEntity ? r.entidade : r.pagina;
	return r;
}

export function wikiRow(c, { usuario, articles }) {
	const matched = articles.length ? findArticles(c.title, c.comment, articles) : [];
	return {
		usuario,
		data: c.timestamp,
		pagina: c.title,
		resumo: c.comment || '',
		artigosDestacados: matched.join(', '),
		tamanho: c.size,
		diferenca: c.sizediff,
		criacao: c.new !== undefined && c.new !== false ? 'Sim' : 'Não',
		link: `https://pt.wikipedia.org/wiki/${encodeURIComponent(c.title)}?diff=${c.revid}`,
	};
}
