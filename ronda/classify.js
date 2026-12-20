/* Ronda — regras sem DOM (testadas em tests/unit/ronda.test.mjs). */

export const REVERT = ['mw-rollback', 'mw-undo', 'mw-manual-revert'];

export const EDIT_CATS = {
	reversao: 'Reversões', aviso: 'Avisos e notificações', eliminacao: 'Propostas de eliminação',
	marcacao: 'Marcações de manutenção', pedido: 'Pedidos (domínio Wikipédia)', criacao: 'Páginas criadas', outra: 'Outras edições'
};

export function classifyEdit(e) {
	const tags = e.tags || [], c = e.comment || '';
	if (tags.some(t => REVERT.includes(t)) || /^(Revertidas|Revertid[ao]|Desfeit|Reversão|Desfazendo)/i.test(c)) return 'reversao';
	if (e.ns === 3) return 'aviso';
	if (/\b(ER|ESR)\b|eliminação|apagar|impugna|\bPE\b/i.test(c)) return 'eliminacao';
	if (e.ns === 4) return 'pedido';
	if (e.new) return 'criacao';
	if (/manuten|esboço|fusão|redireciona|wikifica|sem[- ]fontes|\{\{/i.test(c)) return 'marcacao';
	return 'outra';
}

/* Célula de CSV entre aspas. Valores que começam com = + - @ (ou tab/CR) ganham
   um apóstrofo para não virarem fórmula ao abrir no Excel/LibreOffice. */
export function csvCell(v) {
	let s = String(v ?? '');
	if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
	return '"' + s.replace(/"/g, '""') + '"';
}
