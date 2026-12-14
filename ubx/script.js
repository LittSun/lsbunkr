/**
 * Userboxes · lsbunkr
 * Based on "The Super-Simple Userbox Maker" by Richard Ye (en.wikipedia.org/wiki/User:Richard_Ye)
 * Adapted and extended by Little Sunshine (pt.wikipedia.org/wiki/User:Little_Sunshine)
 */

/**
 * toggle(obj)
 * Mostra/esconde um elemento pelo id.
 */
function toggle(obj) {
	var el = document.getElementById(obj);
	el.style.display = (el.style.display !== 'none' ? 'none' : '');
}

/**
 * setClassName(objId, className)
 * Define a classe CSS de um elemento.
 */
function setClassName(objId, className) {
	document.getElementById(objId).className = className;
}

/**
 * addColorScheme(name, borderc, idback, infoback, idcolor, infocolor)
 * Gera um swatch de esquema de cor no grid de esquemas.
 * Original usava document.write; adaptado para appendChild.
 */
function addColorScheme(name, borderc, idback, infoback, idcolor, infocolor) {
	var g = document.getElementById('scheme-grid');
	if (!g) return;
	var d = document.createElement('div');
	d.className = 'scheme-item';
	d.innerHTML =
		'<div class="scheme-ub">' +
			'<div class="scheme-id" style="background:' + idback + ';color:' + idcolor + ';border-right:1px solid ' + borderc + '">ID</div>' +
			'<div class="scheme-info" style="background:' + infoback + ';color:' + infocolor + '">' + name + '</div>' +
		'</div>' +
		'<div class="scheme-name">' + name + '</div>';
	d.onclick = function () { setColors(borderc, idback, infoback, idcolor, infocolor); };
	g.appendChild(d);
}

/**
 * switchTab(tabname)
 * Troca a aba ativa no painel esquerdo (formulário).
 * Corresponde exatamente ao original.
 */
function switchTab(tabname) {
	['basico', 'cores', 'avancado', 'dicas'].forEach(function (t) {
		document.getElementById('tab-' + t).style.display = 'none';
		setClassName('tablink-' + t, 'tab-btn');
	});
	document.getElementById('tab-' + tabname).style.display = 'block';
	setClassName('tablink-' + tabname, 'tab-btn active');
}

/**
 * switchrTab(tabname)
 * Troca a aba ativa no painel direito (resultado).
 * Corresponde exatamente ao original (rightcode / rightabout).
 */
function switchrTab(tabname) {
	['code', 'about'].forEach(function (t) {
		document.getElementById('right' + t).style.display = 'none';
		setClassName('rtablink-' + t, 'tab-btn');
	});
	document.getElementById('right' + tabname).style.display = 'block';
	setClassName('rtablink-' + tabname, 'tab-btn ractive');
}

/**
 * setColors(borderc, idback, infoback, idcolor, infocolor)
 * Aplica um esquema de cores nos campos e atualiza a pré-visualização.
 * Corresponde exatamente ao original.
 */
function setColors(borderc, idback, infoback, idcolor, infocolor) {
	setVal('f-borderc', borderc);
	setVal('f-idback',  idback);
	setVal('f-infoback', infoback);
	setVal('f-idcolor', idcolor);
	setVal('f-infocolor', infocolor);
	setCP('cp-borderc', borderc);
	setCP('cp-idback',  idback);
	setCP('cp-infoback', infoback);
	setCP('cp-idcolor', idcolor);
	setCP('cp-infocolor', infocolor);
	previewAll();
	generateUserbox();
}

/**
 * generateUserbox()
 * Função principal de geração. Lê os campos do DOM, atualiza a pré-
 * visualização e produz o código wikitext — estrutura do original,
 * estendida com os parâmetros extras do lsbunkr.
 */
function generateUserbox() {
	var id       = gv('f-id')       || 'ID';
	var info     = gv('f-info')     || '';
	var borderc  = gv('f-borderc')  || '#999999';
	var idback   = gv('f-idback')   || '#DDDDDD';
	var infoback = gv('f-infoback') || '#EEEEEE';
	var idcolor  = gv('f-idcolor')  || '#000000';
	var infocolor = gv('f-infocolor') || '#000000';
	var idsize   = gv('f-idsize')   || '14';
	var infosize = gv('f-infosize') || '8';
	var idlh     = gv('f-idlh')     || '1.25em';
	var infolh   = gv('f-infolh')   || '1.25em';
	var idop     = gv('f-idop');
	var infoop   = gv('f-infoop');
	var idw      = gv('f-idw');
	var idh      = gv('f-idh');
	var fl       = gv('f-float')    || 'left';

	// — Atualizar pré-visualização —
	var box   = document.getElementById('prev-box');
	var pid   = document.getElementById('prev-id');
	var pinfo = document.getElementById('prev-info');

	box.style.border      = '1px solid ' + borderc;

	pid.style.background  = idback;
	pid.style.color       = idcolor;
	pid.style.borderRight = '1px solid ' + borderc;
	pid.style.fontSize    = idsize + 'pt';
	pid.style.lineHeight  = idlh;
	pid.style.width       = idw ? (idw + 'px') : '45px';
	pid.style.height      = idh ? (idh + 'px') : '45px';

	pinfo.style.background = infoback;
	pinfo.style.color      = infocolor;
	pinfo.style.fontSize   = infosize + 'pt';
	pinfo.style.lineHeight = infolh;
	pinfo.innerHTML        = parseLinks(renderGenderTemplates(info));

	// — Atualizar célula id (suporta [[Arquivo:...]]) —
	var isFileLink = /\[\[\s*(?:Arquivo|Ficheiro|File|Image|Imagem)\s*:/i.test(id);
	if (isFileLink) {
		if (imgFetchTimer) clearTimeout(imgFetchTimer);
		imgFetchTimer = setTimeout(function () { updateIdCell(id, pid); }, 600);
	} else {
		pid.innerHTML = parseWikilinks(renderGenderTemplates(id));
		document.getElementById('img-status').textContent = '';
	}

	// — Swatches e color pickers —
	['borderc', 'idback', 'infoback', 'idcolor', 'infocolor'].forEach(function (k) {
		var v = gv('f-' + k);
		updateSwatch(k, v);
		try { document.getElementById('cp-' + k).value = v; } catch (e) {}
	});

	// — Aviso de contraste —
	var contrastText = getRenderedContrast(pinfo);
	var cr = Math.min(contrastRatio(idcolor, idback), contrastText);
	document.getElementById('contrast-warn').style.display = cr < 4.5 ? 'block' : 'none';

	// — Gerar código —
	generateCode({ bc: borderc, ib: idback, nb: infoback, ic: idcolor, nc: infocolor,
		id: id, info: info, idsize: idsize, infosize: infosize,
		idlh: idlh, infolh: infolh, idop: idop, infoop: infoop,
		idw: idw, idh: idh, fl: fl });
	saveForm();
}

// ---------------------------------------------------------------------------
// Rascunho salvo no navegador: recarregar a página não perde a userbox.
// ---------------------------------------------------------------------------
var FORM_KEY = 'ubx-rascunho';
var formRestored = false;

function saveForm() {
	if (!formRestored) return; // não sobrescreve o rascunho antes de restaurá-lo
	var data = { type: outputType };
	document.querySelectorAll('[id^="f-"]').forEach(function (el) { data[el.id] = el.value; });
	try { localStorage.setItem(FORM_KEY, JSON.stringify(data)); } catch (e) {}
}

function restoreForm() {
	var data = null;
	try { data = JSON.parse(localStorage.getItem(FORM_KEY) || 'null'); } catch (e) {}
	if (data) {
		Object.keys(data).forEach(function (id) {
			if (id.indexOf('f-') !== 0) return;
			setVal(id, data[id]);
			var key = id.slice(2);
			if (document.getElementById('cp-' + key) && /^#[0-9a-f]{6}$/i.test(data[id])) setCP('cp-' + key, data[id]);
		});
		if (data.type === 1) {
			var btn = document.querySelector('.seg-btn[data-type="1"]');
			if (btn) setType(1, btn);
		}
	}
	formRestored = true;
}

/**
 * preview(x)
 * Atualiza a borda de um campo de texto de cor para refletir o valor atual.
 * Corresponde exatamente ao original.
 */
function preview(x) {
	var color = document.getElementById(x) ? document.getElementById(x).value : '';
	var el    = document.getElementById(x);
	if (!el) return;
	el.style.border      = '1px solid ' + color;
	el.style.borderRight = '15px solid ' + color;
}

/**
 * previewAll()
 * Chama preview() para todos os campos de cor.
 * Corresponde exatamente ao original.
 */
function previewAll() {
	['f-borderc', 'f-idback', 'f-infoback', 'f-idcolor', 'f-infocolor'].forEach(preview);
	['borderc', 'idback', 'infoback', 'idcolor', 'infocolor'].forEach(function (k) {
		updateSwatch(k, gv('f-' + k));
	});
}

// ---------------------------------------------------------------------------
// 2. EXTENSÕES LSBUNKR — funcionalidades além do original
// ---------------------------------------------------------------------------

var outputType  = 0;
var imgCache    = {};
var imgFetchTimer = null;

var DEFAULT_USERBOX_PARAMS = {
	bc: '#999999', bs: '1',
	ib: '#DDDDDD', ic: '#000000', ids: '14', idlh: '1.25em', idw: '45', idh: '45',
	nb: '#EEEEEE', nc: '#000000', infos: '8', infolh: '1.25em', pos: 'left'
};

var DEFAULT_FORM_STATE = {
	id: 'ID',
	info: '{{Est@ usuári@}} está criando uma [[WP:UBX|userbox]] de exemplo.',
	borderc: '#999999', idback: '#DDDDDD', infoback: '#EEEEEE',
	idcolor: '#000000', infocolor: '#000000',
	idsize: '14', idlh: '1.25em', infosize: '8', infolh: '1.25em',
	idw: '', idh: '', idop: '', infoop: '', float: 'left'
};

// Esquemas de cor — equivalente ao addColorScheme() original, dados separados
var SCHEMES = [
	{ name: "Padrão",    bc: "#999999", ib: "#DDDDDD", nb: "#EEEEEE", ic: "#000000", nc: "#000000" },
	{ name: "Escuro",    bc: "#000000", ib: "#666666", nb: "#777777", ic: "#FFFFFF", nc: "#FFFFFF" },
	{ name: "Verde MP",  bc: "#A3BFB1", ib: "#CEF2E0", nb: "#E6FFF2", ic: "#000000", nc: "#000000" },
	{ name: "Azul MP",   bc: "#A3B0BF", ib: "#CEDFF2", nb: "#E6F1FF", ic: "#000000", nc: "#000000" },
	{ name: "Roxo MP",   bc: "#AFA3BF", ib: "#DDCEF2", nb: "#F0E6FF", ic: "#000000", nc: "#000000" },
	{ name: "Cinza MP",  bc: "#CCCCCC", ib: "#CCCCCC", nb: "#FCFCFC", ic: "#000000", nc: "#000000" },
	{ name: "Babel 0",   bc: "#B7B7B7", ib: "#B7B7B7", nb: "#E8E8E8", ic: "#000000", nc: "#000000" },
	{ name: "Babel 1",   bc: "#C0C8FF", ib: "#C0C8FF", nb: "#F0F8FF", ic: "#000000", nc: "#000000" },
	{ name: "Babel 2",   bc: "#77E0E8", ib: "#77E0E8", nb: "#D0F8FF", ic: "#000000", nc: "#000000" },
	{ name: "Babel 3",   bc: "#00CC00", ib: "#00FF00", nb: "#90FF90", ic: "#000000", nc: "#000000" },
	{ name: "Babel 4",   bc: "#CCCC00", ib: "#FFFF00", nb: "#FFFF99", ic: "#000000", nc: "#000000" },
	{ name: "Babel 5",   bc: "#F99C99", ib: "#F99C99", nb: "#F9CBC9", ic: "#000000", nc: "#000000" },
	{ name: "Babel N",   bc: "#6EF7A7", ib: "#6EF7A7", nb: "#C5FCDC", ic: "#000000", nc: "#000000" },
	{ name: "Vermelho",  bc: "#CC3333", ib: "#FFAAAA", nb: "#FFE0E0", ic: "#660000", nc: "#330000" },
	{ name: "Âmbar",     bc: "#CC8800", ib: "#FFDD99", nb: "#FFF5DD", ic: "#553300", nc: "#332200" },
	{ name: "Índigo",    bc: "#5533AA", ib: "#CCBBFF", nb: "#F0EEFF", ic: "#221155", nc: "#110033" },
];

function buildSchemes() {
	// Chama addColorScheme() original para cada esquema
	SCHEMES.forEach(function (s) {
		addColorScheme(s.name, s.bc, s.ib, s.nb, s.ic, s.nc);
	});
	// Marca o primeiro como selecionado
	var first = document.querySelector('#scheme-grid .scheme-item');
	if (first) first.classList.add('selected');
}

// Utilitários de DOM
function setVal(id, v) { var el = document.getElementById(id); if (el) el.value = v; }
function setCP(id, v)  { try { document.getElementById(id).value = v; } catch (e) {} }
function gv(id)        { return (document.getElementById(id) || {}).value || ''; }

function updateSwatch(which, color) {
	var el = document.getElementById('sw-' + which);
	if (el) el.style.background = color;
}

function syncColor(which) {
	var v = document.getElementById('cp-' + which).value;
	setVal('f-' + which, v);
	updateSwatch(which, v);
	generateUserbox();
}

function resetFields() {
	Object.keys(DEFAULT_FORM_STATE).forEach(function (k) {
		var mapping = {
			id: 'f-id', info: 'f-info',
			borderc: 'f-borderc', idback: 'f-idback', infoback: 'f-infoback',
			idcolor: 'f-idcolor', infocolor: 'f-infocolor',
			idsize: 'f-idsize', idlh: 'f-idlh',
			infosize: 'f-infosize', infolh: 'f-infolh',
			idw: 'f-idw', idh: 'f-idh', idop: 'f-idop', infoop: 'f-infoop',
			float: 'f-float'
		};
		if (mapping[k]) setVal(mapping[k], DEFAULT_FORM_STATE[k]);
	});
	['borderc', 'idback', 'infoback', 'idcolor', 'infocolor'].forEach(function (k) {
		setCP('cp-' + k, DEFAULT_FORM_STATE[k]);
	});
	previewAll();
	generateUserbox();
}

function resetField(targetId) {
	var target = document.getElementById(targetId);
	if (!target) return;
	var def = target.dataset.default;
	if (def !== undefined) target.value = def;
	if (targetId.startsWith('f-')) {
		var key = targetId.slice(2);
		var cp  = document.getElementById('cp-' + key);
		if (cp) { setCP('cp-' + key, def); updateSwatch(key, def); }
	}
	generateUserbox();
}

// Contraste WCAG
function hexToRgb(value) {
	if (!value) return null;
	var rgbMatch = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
	if (rgbMatch) return { r: +rgbMatch[1], g: +rgbMatch[2], b: +rgbMatch[3] };
	var hex = value.replace('#', '').trim();
	if (hex.length === 3) hex = hex.split('').map(function (c) { return c + c; }).join('');
	var r = parseInt(hex.substr(0, 2), 16), g = parseInt(hex.substr(2, 2), 16), b = parseInt(hex.substr(4, 2), 16);
	return isNaN(r) ? null : { r: r, g: g, b: b };
}
function relativeLuminance(rgb) {
	var s = [rgb.r, rgb.g, rgb.b].map(function (c) {
		c /= 255;
		return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
	});
	return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
}
function contrastRatio(c1, c2) {
	var r1 = hexToRgb(c1), r2 = hexToRgb(c2);
	if (!r1 || !r2) return 21;
	var l1 = relativeLuminance(r1), l2 = relativeLuminance(r2);
	return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function getRenderedContrast(element) {
	var bg = getComputedStyle(element).backgroundColor;
	var items = [element].concat(Array.from(element.querySelectorAll('*')));
	var minRatio = Infinity;
	items.forEach(function (el) {
		var text = (el.textContent || '').trim();
		if (!text) return;
		var color = getComputedStyle(el).color;
		if (!color) return;
		var ratio = contrastRatio(color, bg);
		if (ratio < minRatio) minRatio = ratio;
	});
	return minRatio === Infinity ? contrastRatio(getComputedStyle(element).color, bg) : minRatio;
}

// Parser de wikitext / links
function parseExternalLinks(text) {
	return text.replace(/\[\s*(https?:\/\/[^\s\]]+)(?:\s+([^\]]*?))?\s*\]/g, function (_, url, label) {
		var display = (label && label.trim()) ? label.trim() : url;
		return '<a href="' + url + '" class="mw-parser-output external" target="_blank" rel="noopener">' + display + '</a>';
	});
}
function parseWikilinks(text) {
	return text.replace(/\[\[\s*([^|\]]+?)\s*(?:\|\s*([\s\S]*?)\s*)?\]\]/g, function (_, page, label) {
		var pageText = page.trim();
		var display  = label === undefined ? pageText : (label.trim() || pageText.replace(/^[^:]+:\s*/i, '').trim());
		var url      = 'https://pt.wikipedia.org/wiki/' + encodeURIComponent(pageText.replace(/ /g, '_'));
		return '<a href="' + url + '" target="_blank" rel="noopener">' + display + '</a>';
	});
}
function parseLinks(text) { return parseWikilinks(parseExternalLinks(text)); }

// Templates de gênero
var GENDER_SNIPPET = '{{Est@ usuári@}} ';
function insertGenderSnippet() {
	var el = document.getElementById('f-info');
	if (!el) return;
	if (!el.value.startsWith(GENDER_SNIPPET)) {
		el.value = GENDER_SNIPPET + el.value;
		generateUserbox();
	}
}
function renderGenderTemplate(tpl) {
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
function renderGenderTemplates(text) {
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

// Busca de imagens do Commons
function detectFileLink(text) {
	var m = text.match(/\[\[\s*(?:Arquivo|Ficheiro|File|Image|Imagem)\s*:\s*([^|\]]+?)(?:\|([^\]]*))?\]\]/i);
	return m ? { name: m[1].trim(), params: m[2] || '' } : null;
}
function extractWidth(params) {
	var m = (params || '').match(/(\d+)\s*px/i);
	return m ? parseInt(m[1]) : null;
}
async function fetchCommonsImage(filename) {
	var key = filename.toLowerCase();
	if (imgCache[key]) return imgCache[key];
	var url = 'https://commons.wikimedia.org/w/api.php?action=query' +
		'&titles=File:' + encodeURIComponent(filename) +
		'&prop=imageinfo&iiprop=url&format=json&origin=*';
	var res  = await fetch(url);
	var data = await res.json();
	var pages = data.query.pages;
	var page  = pages[Object.keys(pages)[0]];
	if (!page || !page.imageinfo || !page.imageinfo[0]) return null;
	imgCache[key] = page.imageinfo[0].url;
	return imgCache[key];
}
async function updateIdCell(idText, pidEl) {
	var status = document.getElementById('img-status');
	var file   = detectFileLink(idText);
	if (file) {
		status.className   = 'img-status loading';
		status.textContent = 'Carregando do Commons…';
		try {
			var imgUrl = await fetchCommonsImage(file.name);
			if (imgUrl) {
				var w = extractWidth(file.params) || 38;
				pidEl.innerHTML = '<img src="' + imgUrl + '" style="width:' + w + 'px" alt="' + file.name + '">';
				status.className   = 'img-status ok';
				status.textContent = '✓ ' + file.name;
			} else {
				pidEl.textContent  = idText;
				status.className   = 'img-status error';
				status.textContent = 'Ficheiro não encontrado no Commons';
			}
		} catch (e) {
			pidEl.textContent  = idText;
			status.className   = 'img-status error';
			status.textContent = 'Erro ao carregar imagem';
		}
	} else {
		pidEl.innerHTML        = parseLinks(idText);
		status.className       = 'img-status';
		status.textContent     = '';
	}
}

// Geração do código wikitext
function appendParam(name, value, defaultValue) {
	if (value == null || value === '') return '';
	if (defaultValue !== undefined && value === defaultValue) return '';
	return ' | ' + name + ' = ' + value + '\n';
}
function generateCode(p) {
	var prefix = outputType === 1 ? 'subst:' : '';
	var code   = '{{' + prefix + 'Userbox\n';
	code += appendParam('border-c', p.bc,      DEFAULT_USERBOX_PARAMS.bc);
	code += appendParam('border-s', '1',        DEFAULT_USERBOX_PARAMS.bs);
	code += appendParam('id-c',     p.ib,      DEFAULT_USERBOX_PARAMS.ib);
	code += appendParam('id-fc',    p.ic,      DEFAULT_USERBOX_PARAMS.ic);
	code += appendParam('id-s',     p.idsize,  DEFAULT_USERBOX_PARAMS.ids);
	code += appendParam('id-lh',    p.idlh,    DEFAULT_USERBOX_PARAMS.idlh);
	if (p.idw && p.idw !== DEFAULT_USERBOX_PARAMS.idw) code += ' | id-w     = ' + p.idw + '\n';
	if (p.idh && p.idh !== DEFAULT_USERBOX_PARAMS.idh) code += ' | id-h     = ' + p.idh + '\n';
	if (p.idop)   code += ' | id-op    = ' + p.idop   + '\n';
	code += appendParam('info-c',   p.nb,      DEFAULT_USERBOX_PARAMS.nb);
	code += appendParam('info-fc',  p.nc,      DEFAULT_USERBOX_PARAMS.nc);
	code += appendParam('info-s',   p.infosize, DEFAULT_USERBOX_PARAMS.infos);
	code += appendParam('info-lh',  p.infolh,  DEFAULT_USERBOX_PARAMS.infolh);
	if (p.infoop) code += ' | info-op  = ' + p.infoop + '\n';
	if (p.fl !== DEFAULT_USERBOX_PARAMS.pos) code += ' | posição  = ' + p.fl + '\n';
	code += ' | id       = ' + p.id   + '\n';
	code += ' | info     = ' + p.info + '\n';
	code += '}}';
	document.getElementById('code-out').textContent = code;
}

function setType(t, btn) {
	outputType = t;
	// Há dois seletores de tipo (formulário e código): os dois ficam iguais.
	document.querySelectorAll('.seg-btn').forEach(function (b) { b.classList.toggle('active', Number(b.dataset.type) === t); });
	generateUserbox();
}

function copyCode() {
	var txt = document.getElementById('code-out').textContent;
	var btn = document.getElementById('copy-btn');
	navigator.clipboard.writeText(txt).then(function () {
		btn.classList.add('copied');
		btn.textContent = '✓ Copiado!';
		setTimeout(function () { btn.classList.remove('copied'); btn.textContent = 'Copiar'; }, 2000);
	}, function () {
		btn.textContent = 'Não copiou — selecione o código';
		setTimeout(function () { btn.textContent = 'Copiar'; }, 2500);
	});
}

// ---------------------------------------------------------------------------
// 3. CHEAT SHEET
// ---------------------------------------------------------------------------

var CHEAT_SECTIONS = [
	{
		title: 'Formatação de texto',
		items: [
			{ code: "''texto''",          desc: 'itálico',        preview: '<i>texto</i>' },
			{ code: "'''texto'''",         desc: 'negrito',        preview: '<b>texto</b>' },
			{ code: "'''''texto'''''",     desc: 'negrito+itálico',preview: '<b><i>texto</i></b>' },
			{ code: '<small>texto</small>',desc: 'menor',          preview: '<span style="font-size:9px">texto</span>' },
			{ code: '<big>texto</big>',    desc: 'maior',          preview: '<span style="font-size:14px">texto</span>' },
			{ code: '<span style="color:#505477">texto</span>', desc: 'cor inline', preview: '<span style="color:#505477">texto</span>' },
			{ code: '<br>',               desc: 'quebra de linha', preview: '↵' },
		]
	},
	{
		title: 'Wikilinks & ligações externas',
		items: [
			{ code: '[[Página]]',                  desc: 'ligação simples',   preview: '<a style="color:#36c">Página</a>' },
			{ code: '[[Página|rótulo]]',            desc: 'ligação com texto', preview: '<a style="color:#36c">rótulo</a>' },
			{ code: '[[Ficheiro:Nome.png|40px]]',   desc: 'imagem',           preview: '🖼' },
			{ code: '[https://exemplo.com Texto]',  desc: 'ligação externa',  preview: '<a style="color:#36c">Texto ↗</a>' },
			{ code: '{{PAGENAME}}',                 desc: 'nome da página',   preview: '<span style="color:#888">variável</span>' },
		]
	},
	{
		title: 'CSS para id-op / info-op',
		items: [
			{ code: 'font-weight:bold;',        desc: 'negrito',      preview: '<b>AB</b>' },
			{ code: 'font-style:italic;',       desc: 'itálico',      preview: '<i>AB</i>' },
			{ code: 'text-align:center;',       desc: 'centralizar',  preview: '≡' },
			{ code: 'font-family:monospace;',   desc: 'monoespaçada', preview: '<span style="font-family:monospace;font-size:10px">AB</span>' },
			{ code: 'letter-spacing:2px;',      desc: 'espaçamento',  preview: '<span style="letter-spacing:2px;font-size:10px">AB</span>' },
			{ code: 'text-transform:uppercase;',desc: 'maiúsculas',   preview: '<span style="text-transform:uppercase;font-size:9px">ab</span>' },
			{ code: 'border-radius:50%;',       desc: 'id circular',  preview: '⬤' },
		]
	},
];

function buildCheatSheet() {
	var container = document.getElementById('cheat-sheet-content');
	if (!container) return;
	CHEAT_SECTIONS.forEach(function (section) {
		var h = document.createElement('div');
		h.className = 'cs-section-title';
		h.textContent = section.title;
		container.appendChild(h);

		var card = document.createElement('div');
		card.className = 'cs-card';

		section.items.forEach(function (item) {
			var row = document.createElement('div');
			row.className = 'cs-row';

			var codeEl = document.createElement('span');
			codeEl.className = 'cs-code';
			codeEl.textContent = item.code;
			codeEl.title = 'Clique para copiar';
			codeEl.onclick = function () { csSnippetCopy(item.code); };

			var meta = document.createElement('div');
			meta.className = 'cs-meta';

			var descEl = document.createElement('span');
			descEl.className = 'cs-desc';
			descEl.innerHTML = item.desc;

			var prevEl = document.createElement('span');
			prevEl.className = 'cs-preview';
			prevEl.innerHTML = item.preview || '';

			meta.appendChild(descEl);
			meta.appendChild(prevEl);
			row.appendChild(codeEl);
			row.appendChild(meta);
			card.appendChild(row);
		});
		container.appendChild(card);
	});
}

function csSnippetCopy(text) {
	navigator.clipboard.writeText(text).then(function () {
		var t = document.getElementById('cs-toast');
		t.classList.add('show');
		setTimeout(function () { t.classList.remove('show'); }, 1500);
	}).catch(function () {
		var el = document.createElement('textarea');
		el.value = text;
		document.body.appendChild(el);
		el.select();
		document.execCommand('copy');
		document.body.removeChild(el);
	});
}

// ---------------------------------------------------------------------------
// 4. INIT — equivalente ao onload="previewAll(); generateUserbox();" original
// ---------------------------------------------------------------------------

document.addEventListener('DOMContentLoaded', function () {
	buildSchemes();
	buildCheatSheet();
	restoreForm();
	previewAll();
	generateUserbox();

	// Tabs esquerda — switchTab()
	document.querySelectorAll('.tab-btn[data-tab]').forEach(function (btn) {
		btn.addEventListener('click', function () { switchTab(btn.dataset.tab); });
	});

	// Tabs direita — switchrTab()
	document.querySelectorAll('.rtab-btn[data-rtab]').forEach(function (btn) {
		btn.addEventListener('click', function () { switchrTab(btn.dataset.rtab); });
	});

	// Tipo de saída
	document.querySelectorAll('.seg-btn').forEach(function (btn) {
		btn.addEventListener('click', function () { setType(Number(btn.dataset.type), btn); });
	});

	// Reset
	document.getElementById('reset-btn')?.addEventListener('click', resetFields);
	document.querySelectorAll('.reset-field-btn').forEach(function (btn) {
		btn.addEventListener('click', function () { resetField(btn.dataset.target); });
	});

	// Gênero
	document.getElementById('insert-gender-btn')?.addEventListener('click', insertGenderSnippet);

	// Copiar código
	document.getElementById('copy-btn').addEventListener('click', copyCode);

	// Inputs — onkeyup="generateUserbox()" original → evento input
	document.querySelectorAll(
		'#tab-basico input, #tab-basico textarea, ' +
		'#tab-cores input[type=text], ' +
		'#tab-avancado input, #tab-avancado select'
	).forEach(function (el) {
		var ev = el.tagName.toLowerCase() === 'select' ? 'change' : 'input';
		el.addEventListener(ev, generateUserbox);
	});

	// Color pickers — syncColor()
	document.querySelectorAll('#tab-cores input[type=color]').forEach(function (el) {
		el.addEventListener('input', function () { syncColor(el.id.replace('cp-', '')); });
	});
});