/* Mais+ — geração das planilhas (usa o SheetJS global, carregado em /vendor). */
import { normalizeTitle } from './contribs.js';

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

const today = () => new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD no fuso local

export function exportToXlsx(rows, hasQids, hasPids, pagepileQidsList) {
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
		declaracao: 'Declaração comum/selecionada',
	};

	const pagepileSet = new Set((pagepileQidsList || []).map((q) => q.toUpperCase()));
	const isFromPagePile = (r) => pagepileSet.has((r.entidade || r.pagina || '').toUpperCase());

	const toSheetRow = (r) => ({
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
		[headerMap.declaracao]: r.pidsDestacados ? 'Selecionada' : '',
	});

	const wb = XLSX.utils.book_new();
	const addSheet = (list, name) => {
		const ws = XLSX.utils.json_to_sheet(list.map(toSheetRow));
		addHyperlinks(ws, headerMap.link);
		addHyperlinks(ws, headerMap.linkDiff);
		XLSX.utils.book_append_sheet(wb, ws, name);
	};

	addSheet(rows, 'Todas as contribuições');

	if (hasQids) {
		const highlightedQ = rows.filter((r) => r.qidsDestacados);
		if (highlightedQ.length > 0) addSheet(highlightedQ, 'Com QIDs destacados');
	}

	if (hasPids) {
		const highlightedP = rows.filter((r) => r.pidsDestacados);
		if (highlightedP.length > 0) addSheet(highlightedP, 'Com PIDs destacados');
	}

	if (pagepileQidsList && pagepileQidsList.length > 0) {
		const pagepileRows = rows.filter(isFromPagePile);
		if (pagepileRows.length > 0) addSheet(pagepileRows, 'Itens do PagePile');
	}

	XLSX.writeFile(wb, `contribs-wikidata-${today()}.xlsx`);
}

export function exportToXlsxWiki(rows, hasArticles, pagepileArticlesList) {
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
		link: 'Link',
	};

	const normalizedSet = new Set((pagepileArticlesList || []).map(normalizeTitle));
	const isFromPagePile = (r) => normalizedSet.has(normalizeTitle(r.pagina));

	const toSheetRow = (r) => ({
		[headerMap.usuario]: r.usuario,
		[headerMap.data]: r.data,
		[headerMap.pagina]: r.pagina,
		[headerMap.resumo]: r.resumo,
		[headerMap.artigosDestacados]: r.artigosDestacados,
		[headerMap.tamanho]: r.tamanho,
		[headerMap.diferenca]: r.diferenca,
		[headerMap.criacao]: r.criacao,
		[headerMap.pagepile]: isFromPagePile(r) ? 'Sim' : 'Não',
		[headerMap.link]: r.link,
	});

	const wb = XLSX.utils.book_new();
	const addSheet = (list, name) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(list.map(toSheetRow)), name);

	addSheet(rows, 'Todas as contribuições');

	if (hasArticles) {
		const highlighted = rows.filter((r) => r.artigosDestacados);
		if (highlighted.length > 0) addSheet(highlighted, 'Com artigos destacados');
	}

	if (pagepileArticlesList && pagepileArticlesList.length > 0) {
		const pagepileRows = rows.filter(isFromPagePile);
		if (pagepileRows.length > 0) addSheet(pagepileRows, 'Itens do PagePile');
	}

	XLSX.writeFile(wb, `contribs-wikipedia-${today()}.xlsx`);
}
