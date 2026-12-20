import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	entityId, extractTipoEdicao, findArticles, findQids, finishWikidataRow, formatWikiDate, formatWikiTime,
	parseLines, toISODate, wikiRow, wikidataRow,
} from '../../mais/contribs.js';

test('parseLines ignora linhas vazias e espaços', () => {
	assert.deepEqual(parseLines(' Ana \n\n  Bia\n'), ['Ana', 'Bia']);
});

test('toISODate mantém os limites em UTC (comportamento original)', () => {
	assert.equal(toISODate('2026-08-05', false), '2026-08-05T00:00:00Z');
	assert.equal(toISODate('2026-08-05', true), '2026-08-05T23:59:59Z');
	assert.equal(toISODate('', true), null);
});

test('entityId reconhece propriedades do Wikidata', () => {
	assert.equal(entityId('Q42'), 'Q42');
	assert.equal(entityId('Property:P31'), 'P31');
	assert.equal(entityId('Lexeme:L1'), 'Lexeme:L1');
});

test('findQids casa pelo título (itens e propriedades) e pelo resumo', () => {
	assert.deepEqual(findQids('Q42', '', ['Q42']), ['Q42']);
	assert.deepEqual(findQids('Property:P31', '', ['P31']), ['P31']);
	assert.deepEqual(findQids('Q1', '/* wbsetclaim-create:2||1 */ [[Property:P172]]: [[Q3472292]]', ['P172', 'Q3472292', 'Q347']), ['P172', 'Q3472292']);
	assert.deepEqual(findQids('Q5', 'Q12', ['Q1']), [], 'Q1 não casa com Q12');
});

test('findQids não quebra com texto que parece expressão regular', () => {
	assert.deepEqual(findQids('Q1', 'abc', ['Q1(']), []);
});

test('findArticles normaliza título e procura no resumo', () => {
	assert.deepEqual(findArticles('Sanité_Belair', '', ['Sanité Belair']), ['Sanité Belair']);
	assert.deepEqual(findArticles('Outra', 'ver [[Victoria Montou]]', ['Victoria Montou', 'Dédée Bazile']), ['Victoria Montou']);
});

test('datas e horas no formato da Wikipédia', () => {
	assert.equal(formatWikiDate('2026-08-05T13:45:00Z'), '5 de agosto de 2026');
	assert.equal(formatWikiTime('2026-08-05T13:45:00Z'), '13:45');
	assert.equal(formatWikiDate('lixo'), '');
});

test('extractTipoEdicao pega o trecho antes dos dois-pontos', () => {
	assert.equal(extractTipoEdicao('Criou a declaração: x'), '‎Criou a declaração');
	assert.equal(extractTipoEdicao(''), '');
});

test('linha do Wikidata para página de propriedade', () => {
	const c = { title: 'Property:P31', comment: '', timestamp: '2026-08-05T13:45:00Z', sizediff: 12, size: 100, revid: 9 };
	const r = wikidataRow(c, { usuario: 'Ana', parcial: '05/08', qids: ['P31'], resumo: 'Editou' });
	assert.equal(r.pidsDestacados, 'P31');
	finishWikidataRow(r, (id) => ({ P31: 'instância de' })[id] || '');
	assert.equal(r.qValue, 'P31');
	assert.equal(r.paginaLabel, 'instância de');
	assert.match(r.dadoCompleto, /instância de \(P31\)/);
	assert.equal(r.positivo, 12);
	assert.equal(r.negativo, '');
});

test('linha da Wikipédia: página nova nos dois formatos da API', () => {
	const base = { title: 'X', comment: '', timestamp: 't', size: 1, sizediff: 1, revid: 1 };
	assert.equal(wikiRow({ ...base, new: '' }, { usuario: 'a', articles: [] }).criacao, 'Sim');
	assert.equal(wikiRow({ ...base, new: true }, { usuario: 'a', articles: [] }).criacao, 'Sim');
	assert.equal(wikiRow({ ...base, new: false }, { usuario: 'a', articles: [] }).criacao, 'Não');
	assert.equal(wikiRow(base, { usuario: 'a', articles: [] }).criacao, 'Não');
});
