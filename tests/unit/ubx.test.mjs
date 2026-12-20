import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contrastRatio, detectFileLink, extractWidth, parseLinks, renderGenderTemplates } from '../../ubx/wikitext.js';

test('wikilinks e ligações externas', () => {
	assert.equal(parseLinks('[[WP:UBX|userbox]]'), '<a href="https://pt.wikipedia.org/wiki/WP%3AUBX" target="_blank" rel="noopener">userbox</a>');
	assert.match(parseLinks('[https://example.org exemplo]'), /href="https:\/\/example\.org"[^>]*>exemplo<\/a>/);
	assert.doesNotMatch(parseLinks('[javascript:alert(1) x]'), /<a/);
});

test('predefinições de gênero', () => {
	assert.equal(renderGenderTemplates('{{Est@ usuári@}} edita'), 'Este(a) usuário(a) edita');
	assert.equal(renderGenderTemplates('{{gender:|ele|ela|elu}}'), 'elu');
});

test('imagens do Commons', () => {
	assert.deepEqual(detectFileLink('[[Arquivo:Foo.png|40px]]'), { name: 'Foo.png', params: '40px' });
	assert.equal(extractWidth('40px'), 40);
});

test('contraste WCAG', () => {
	assert.equal(Math.round(contrastRatio('#000000', '#ffffff')), 21);
	assert.equal(contrastRatio('#777', '#777'), 1);
});
