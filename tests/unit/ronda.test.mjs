import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyEdit, csvCell } from '../../ronda/classify.js';

test('classifyEdit: reversões por etiqueta ou resumo', () => {
	assert.equal(classifyEdit({ tags: ['mw-rollback'] }), 'reversao');
	assert.equal(classifyEdit({ comment: 'Desfeita a edição 123' }), 'reversao');
});

test('classifyEdit: domínios e resumos', () => {
	assert.equal(classifyEdit({ ns: 3, comment: 'Aviso' }), 'aviso');
	assert.equal(classifyEdit({ ns: 0, comment: 'Marcação para ER' }), 'eliminacao');
	assert.equal(classifyEdit({ ns: 4, comment: 'Pedido' }), 'pedido');
	assert.equal(classifyEdit({ ns: 0, new: true, comment: 'Nova' }), 'criacao');
	assert.equal(classifyEdit({ ns: 0, comment: '{{esboço}}' }), 'marcacao');
	assert.equal(classifyEdit({ ns: 0, comment: 'ajuste' }), 'outra');
});

test('csvCell escapa aspas e neutraliza fórmulas', () => {
	assert.equal(csvCell('a"b'), '"a""b"');
	assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
	assert.equal(csvCell('+1'), '"\'+1"');
	assert.equal(csvCell(null), '""');
	assert.equal(csvCell(12), '"12"');
});
