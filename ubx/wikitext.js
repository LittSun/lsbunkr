/* Userboxes — parser de wikitexto da prévia, contraste e saneamento de HTML.
   Funções puras (exceto sanitizeHtml, que usa DOMParser); testadas em
   tests/unit/ubx.test.mjs. */

// Parser de wikitext / links
export function parseExternalLinks(text) {
	return text.replace(/\[\s*(https?:\/\/[^\s\]]+)(?:\s+([^\]]*?))?\s*\]/g, function (_, url, label) {
		var display = (label && label.trim()) ? label.trim() : url;
		return '<a href="' + url + '" class="mw-parser-output external" target="_blank" rel="noopener">' + display + '</a>';
	});
}
export function parseWikilinks(text) {
	return text.replace(/\[\[\s*([^|\]]+?)\s*(?:\|\s*([\s\S]*?)\s*)?\]\]/g, function (_, page, label) {
		var pageText = page.trim();
		var display  = label === undefined ? pageText : (label.trim() || pageText.replace(/^[^:]+:\s*/i, '').trim());
		var url      = 'https://pt.wikipedia.org/wiki/' + encodeURIComponent(pageText.replace(/ /g, '_'));
		return '<a href="' + url + '" target="_blank" rel="noopener">' + display + '</a>';
	});
}
export function parseLinks(text) { return parseWikilinks(parseExternalLinks(text)); }

export function renderGenderTemplate(tpl) {
	var inner = tpl.slice(2, -2);
	var parts = [], buffer = '', depth = 0;
	for (var i = 0; i < inner.length; i++) {
		var pair = inner.slice(i, i + 2);
		if (pair === '{{') { depth++; buffer += pair; i++; continue; }
		if (pair === '}}' && depth > 0) { depth--; buffer += pair; i++; continue; }
		if (inner[i] === '|' && depth === 0) { parts.push(buffer); buffer = ''; continue; }
		buffer += inner[i];
	}
	parts.push(buffer);
	var head = parts.shift().trim();
	if (!/^gender\s*:/i.test(head)) return tpl;
	var values = parts.map(function (p) { return p.trim(); });
	return values.length >= 3 ? values[2] : (values[0] || '');
}
export function renderGenderTemplates(text) {
	if (!text) return '';
	text = text.replace(/\{\{\s*Est@\s+usuári@\s*\}\}/gi, 'Este(a) usuário(a)');
	var regex = /\{\{\s*gender\s*:/gi, result = '', lastIndex = 0, match;
	while ((match = regex.exec(text)) !== null) {
		var start = match.index;
		result += text.slice(lastIndex, start);
		var depth = 1, i = start + 2;
		while (i < text.length && depth > 0) {
			if (text[i] === '{' && text[i+1] === '{') { depth++; i += 2; continue; }
			if (text[i] === '}' && text[i+1] === '}') { depth--; i += 2; continue; }
			i++;
		}
		if (depth !== 0) { result += text.slice(start); lastIndex = text.length; break; }
		result += renderGenderTemplate(text.slice(start, i));
		lastIndex = i; regex.lastIndex = i;
	}
	return result + text.slice(lastIndex);
}

// Contraste WCAG
export function hexToRgb(value) {
	if (!value) return null;
	var rgbMatch = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
	if (rgbMatch) return { r: +rgbMatch[1], g: +rgbMatch[2], b: +rgbMatch[3] };
	var hex = value.replace('#', '').trim();
	if (hex.length === 3) hex = hex.split('').map(function (c) { return c + c; }).join('');
	var r = parseInt(hex.substr(0, 2), 16), g = parseInt(hex.substr(2, 2), 16), b = parseInt(hex.substr(4, 2), 16);
	return Number.isNaN(r) ? null : { r: r, g: g, b: b };
}
export function relativeLuminance(rgb) {
	var s = [rgb.r, rgb.g, rgb.b].map(function (c) {
		c /= 255;
		return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
	});
	return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
}
export function contrastRatio(c1, c2) {
	var r1 = hexToRgb(c1), r2 = hexToRgb(c2);
	if (!r1 || !r2) return 21;
	var l1 = relativeLuminance(r1), l2 = relativeLuminance(r2);
	return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
export function detectFileLink(text) {
	var m = text.match(/\[\[\s*(?:Arquivo|Ficheiro|File|Image|Imagem)\s*:\s*([^|\]]+?)(?:\|([^\]]*))?\]\]/i);
	return m ? { name: m[1].trim(), params: m[2] || '' } : null;
}
export function extractWidth(params) {
	var m = (params || '').match(/(\d+)\s*px/i);
	return m ? parseInt(m[1], 10) : null;
}

/* Remove o que pode executar código, mantendo a formatação HTML que a
   Userbox aceita (span, b, i, small, img etc.). Devolve um fragmento. */
var BLOCKED_TAGS = 'script,iframe,frame,frameset,object,embed,link,meta,style,base,form,noscript,template';
export function sanitizeHtml(html) {
	// Documento separado e inerte: nada carrega nem executa enquanto é limpo
	// (com <template>, o Chrome já acusava a CSP só de ver o onclick).
	// Antes do parse, os atributos on* viram data-blocked-on*: assim o navegador
	// nem chega a avaliá-los (o Chrome acusa a CSP já no parse, mesmo inerte).
	var neutral = String(html).replace(/<[a-z][^>]*>/gi, function (tag) {
		return tag.replace(/([\s\/"'])on([a-z]+\s*=)/gi, '$1data-blocked-on$2');
	});
	var body = new DOMParser().parseFromString('<!DOCTYPE html><body>' + neutral, 'text/html').body;
	body.querySelectorAll(BLOCKED_TAGS).forEach(function (el) { el.remove(); });
	body.querySelectorAll('*').forEach(function (el) {
		Array.from(el.attributes).forEach(function (attr) {
			var name = attr.name.toLowerCase();
			var value = attr.value.replace(/[\u0000-\u0020]/g, '').toLowerCase();
			if (name.indexOf('on') === 0 || name.indexOf('data-blocked-on') === 0) el.removeAttribute(attr.name);
			else if (/^(href|src|xlink:href|action|formaction|srcset)$/.test(name) && /^(javascript|vbscript|data):/.test(value) &&
				!(name === 'src' && /^data:image\//.test(value))) el.removeAttribute(attr.name);
		});
	});
	var fragment = document.createDocumentFragment();
	while (body.firstChild) fragment.appendChild(document.adoptNode(body.firstChild));
	return fragment;
}
