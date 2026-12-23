/* Ronda — estatísticas de uso da etiqueta. Módulo: as variáveis daqui não
   vazam para o escopo global (antes, o arquivo inteiro ficava num bloco { }). */
import { api as mwApi, each as mwEach } from '../shared/js/mw-api.js';
import { EDIT_CATS, classifyEdit, csvCell } from './classify.js';

new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document.getElementById('out'),{childList:true,subtree:true});
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => n.toLocaleString('pt-BR');
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const DAY = 864e5;
/* Fuso: as datas exibidas são "de parede" — um Date cujos campos locais (getHours etc.)
   mostram o horário no fuso escolhido. Em UTC, desloca pelo fuso do navegador. */
let UTC = false;
const toWall = d => UTC ? new Date(d.getTime() + d.getTimezoneOffset() * 6e4) : d;
const toReal = w => UTC ? new Date(w.getTime() - w.getTimezoneOffset() * 6e4) : w;
const tzLabel = () => UTC ? 'UTC' : 'fuso do navegador';
const todayYmd = () => ymd(toWall(new Date()));
const LOG_LABELS = {
	'delete/delete': 'Eliminações', 'delete/restore': 'Restauros', 'delete/revision': 'Ocultações de revisão',
	'delete/event': 'Ocultações de registro', 'suppress/revision': 'Supressões de revisão',
	'block/block': 'Bloqueios', 'block/reblock': 'Bloqueios alterados', 'block/unblock': 'Desbloqueios',
	'protect/protect': 'Proteções', 'protect/modify': 'Proteções alteradas', 'protect/unprotect': 'Desproteções',
	'move/move': 'Moções', 'move/move_redir': 'Moções', 'rights/rights': 'Mudanças de estatuto', 'patrol/patrol': 'Patrulhas',
	'create/create': 'Criações', 'merge/merge': 'Fusões de histórico'
};
const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

let state = { actions: [], ns: {}, wiki: '', tag: '', installs: [], hitcount: null, from: null, to: null, sortKey: 'total' };

/* ---------- escala dos gráficos ---------- */
/* "Usar escala logarítmica" vale para todos os gráficos (barras por dia, mapa de horários
   e barras de tipo/domínio/páginas). Em vez de v/máx, cada medida usa log(1+v)/log(1+máx),
   o que espalha os valores baixos quando há um pico isolado. Números e % continuam reais. */
const LOG_KEY = 'ronda-escala-log';
let LOG = false;
try {
	const v = localStorage.getItem(LOG_KEY);
	// herda as opções separadas que existiram antes (mapa / gráfico por dia)
	LOG = v !== null ? v === '1' : (localStorage.getItem('ronda-mapa-log') === '1' || localStorage.getItem('ronda-barras-log') === '1');
} catch (e) {}
{
	const e = new URLSearchParams(location.search).get('escala');
	if (e) LOG = e === 'log';
}
const scale = (v, max) => max <= 0 ? 0 : LOG ? Math.log1p(v) / Math.log1p(max) : v / max;
// Controle procurado com ?. : se um HTML antigo (em cache) vier junto com este script,
// a página funciona sem ele em vez de parar com erro.
if ($('logScale')) $('logScale').checked = LOG;
$('logScale')?.addEventListener('change', () => {
	LOG = $('logScale').checked;
	try { localStorage.setItem(LOG_KEY, LOG ? '1' : '0'); } catch (e) {}
	try {
		const u = new URL(location.href);
		if (LOG) u.searchParams.set('escala', 'log'); else u.searchParams.delete('escala');
		history.replaceState(null, '', u);
	} catch (e) {}
	if (!$('out').hidden) render(); // só redesenha: os dados carregados são os mesmos
});

/* ---------- mapa de horários ---------- */
/* Intensidade contínua: cada célula mistura a cor das edições com o fundo na proporção
   do seu total em relação à célula mais movimentada (ou do log, na escala logarítmica). */
function renderHeat() {
	if (state.perPerson) {
		$('heat').innerHTML = '<p class="heat-off">Os horários não aparecem em consultas filtradas por usuário. Sem filtro, o mapa mostra o uso do Ronda por todos.</p>';
		return;
	}
	const H = Array.from({ length: 7 }, () => Array(24).fill(0));
	state.heatA.forEach(a => H[a.w.getDay()][a.w.getHours()]++);
	const hmax = Math.max(1, ...H.flat());
	let h = '<span></span>' + Array.from({ length: 24 }, (_, i) => '<span class="hl" style="text-align:center">' + (i % 6 === 0 ? i + 'h' : '') + '</span>').join('');
	[1, 2, 3, 4, 5, 6, 0].forEach(d => {
		h += '<span class="hl">' + WD[d] + '</span>' + H[d].map((n, hr) => {
			// células com ação nunca somem: no mínimo 8% da cor
			const pct = n === 0 ? 0 : Math.round(8 + 92 * scale(n, hmax));
			const key = 'h:' + d + ':' + hr;
			return '<div style="--i:' + pct + '%"' + (n ? ' data-fkey="' + key + '"' : '') + (state.filter === key ? ' class="sel"' : '') + ' title="' + WD[d] + ' ' + hr + 'h: ' + fmt(n) + (n === 1 ? ' ação' : ' ações') + '"></div>';
		}).join('');
	});
	$('heat').innerHTML = h;
}

/* ---------- controles ---------- */
const qs = new URLSearchParams(location.search);
try { UTC = qs.get('fuso') ? qs.get('fuso') === 'utc' : localStorage.getItem('ronda-fuso') === 'utc'; } catch (e) {}
const tzBtns = [...document.querySelectorAll('.tz button')];
function showTz() {
	tzBtns.forEach(b => b.setAttribute('aria-pressed', String((b.dataset.tz === 'utc') === UTC)));
	$('heatNote').textContent = 'Ações por dia da semana e hora (' + tzLabel() + ').';
}
showTz();
tzBtns.forEach(b => b.addEventListener('click', () => {
	const next = b.dataset.tz === 'utc';
	if (next === UTC) return;
	const oldToday = todayYmd(), oldRange = $('de').value + '|' + $('ate').value;
	UTC = next;
	try { localStorage.setItem('ronda-fuso', UTC ? 'utc' : 'local'); } catch (e) {}
	showTz();
	// só muda a exibição: os dados carregados e o intervalo consultado continuam os mesmos
	try {
		const u = new URL(location.href);
		if (UTC) u.searchParams.set('fuso', 'utc'); else u.searchParams.delete('fuso');
		history.replaceState(null, '', u);
	} catch (e) {}
	/* "Hoje" depende do fuso: um atalho de período, ou um "Até" que era o hoje do fuso
	   anterior, passa a terminar no hoje do fuso novo — e aí é preciso consultar de novo. */
	if (preset !== null) setPreset(preset);
	else if ($('ate').value === oldToday) $('ate').value = todayYmd();
	if ($('de').value + '|' + $('ate').value !== oldRange && state.loadedAt) { load(); return; }
	if (!$('out').hidden) { render(); if (state.loadedAt && !$('status').classList.contains('err')) statusDone(); }
}));
const presetBtns = [...document.querySelectorAll('.presets button[data-d]')];
/* Atalho de período ativo (nº de dias; 0 = tudo) ou null quando as datas são escolhidas à mão.
   O link guarda o atalho (?dias=N), não as datas, para que recarregar noutro dia ande junto. */
let preset = null;
function setPreset(days) {
	preset = days;
	presetBtns.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.d) === days)));
	const today = toWall(new Date());
	$('ate').value = ymd(today);
	$('de').value = days ? ymd(new Date(today.getTime() - (days - 1) * DAY)) : '';
}
function clearPreset() {
	preset = null;
	presetBtns.forEach(b => b.setAttribute('aria-pressed', 'false'));
}
presetBtns.forEach(b => b.addEventListener('click', () => { setPreset(Number(b.dataset.d)); load(); }));
['de', 'ate'].forEach(id => $(id).addEventListener('change', clearPreset));
// O "Hoje" do seletor nativo usa sempre o fuso do navegador; este usa o fuso escolhido.
$('hoje')?.addEventListener('click', () => { $('ate').value = todayYmd(); clearPreset(); });

if (qs.get('wiki')) $('wiki').value = qs.get('wiki');
if (qs.get('etiqueta')) $('tag').value = qs.get('etiqueta');
if (qs.get('usuario')) $('usr').value = qs.get('usuario');
if (/^\d+$/.test(qs.get('dias') || '')) setPreset(Number(qs.get('dias')));
else if (qs.get('de') !== null || qs.get('ate')) {
	clearPreset();
	$('de').value = qs.get('de') || '';
	$('ate').value = qs.get('ate') || todayYmd(); // sem "ate" no link = até hoje
} else setPreset(30);

function statusDone() {
	status('Atualizado às ' + toWall(state.loadedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + (UTC ? ' UTC' : '') + ' — ' + fmt(state.actions.length) + ' ações.');
}
function status(msg, err) { $('status').textContent = msg; $('status').className = err ? 'err' : ''; }

/* ---------- API ---------- */
// A API do wiki escolhido (só domínios da Wikimedia; ver shared/js/mw-api.js).
// Limite de consultas atingido (429): a página avisa, espera e continua sozinha.
const API_OPTS = { limitRetries: 5, onWait: ms => {
	const msg = 'Limite de consultas da Wikimedia atingido; continuando em ' + Math.ceil(ms / 1000) + ' s…';
	if ($('go').disabled) status(msg); else { statusDone(); $('status').textContent += ' ' + msg; }
} };
const api = params => mwApi(state.wiki, params, API_OPTS);
const each = (params, listKey, onBatch) => mwEach(state.wiki, params, listKey, onBatch, API_OPTS);

/* Fatos que não mudam mais (primeira ação de cada pessoa, eliminações já registradas)
   ficam guardados no navegador, para não serem consultados a cada visita. */
const memoKey = kind => 'ronda-memo:' + kind + ':' + state.wiki + ':' + state.tag;
function readMemo(kind) {
	try { return new Map(Object.entries(JSON.parse(localStorage.getItem(memoKey(kind))) || {})); } catch (e) { return new Map(); }
}
function writeMemo(kind, map) {
	try { localStorage.setItem(memoKey(kind), JSON.stringify(Object.fromEntries(map))); } catch (e) {}
}
const iso = d => d.toISOString().replace(/\.\d+Z$/, 'Z');

/* Registros etiquetados num intervalo (instantes reais); quem aparecer entra em `users`. */
async function fetchLogs(fromR, toR, onlyUsers, users, actions, progress) {
	const lp = { action: 'query', list: 'logevents', letag: state.tag, lelimit: 'max', leprop: 'ids|title|type|user|timestamp|comment|details|tags' };
	lp.lestart = iso(toR); if (fromR) lp.leend = iso(fromR);
	if (onlyUsers.length === 1) lp.leuser = onlyUsers[0];
	await each(lp, 'logevents', b => {
		b.forEach(l => {
			if (onlyUsers.length && !onlyUsers.includes(l.user)) return;
			if (!l.user) return;
			users.add(l.user);
			const key = l.type + '/' + l.action;
			actions.push({ kind: 'log', ts: new Date(l.timestamp), user: l.user, title: l.title || '', ns: l.ns, cat: key,
				label: LOG_LABELS[key] || key, comment: l.comment || '', id: l.logid });
		});
		if (progress) progress();
	});
}
/* Edições etiquetadas de cada usuário da lista num intervalo. */
async function fetchEdits(fromR, toR, list, actions, progress) {
	let edits = 0;
	for (let i = 0; i < list.length; i += 50) {
		const up = { action: 'query', list: 'usercontribs', ucuser: list.slice(i, i + 50).join('|'), uctag: state.tag, uclimit: 'max',
			ucprop: 'ids|title|timestamp|comment|sizediff|flags|tags' };
		up.ucstart = iso(toR); if (fromR) up.ucend = iso(fromR);
		await each(up, 'usercontribs', b => {
			b.forEach(e => {
				const cat = classifyEdit(e);
				actions.push({ kind: 'edit', ts: new Date(e.timestamp), user: e.user, title: e.title, ns: e.ns, cat,
					label: EDIT_CATS[cat], comment: e.comment || '', id: e.revid, diff: e.sizediff, isNew: !!e.new,
					// o MediaWiki marca com mw-reverted a edição que alguém desfez depois
					reverted: (e.tags || []).includes('mw-reverted') });
				edits++;
			});
			if (progress) progress(i, edits);
		});
	}
}
/* Roda fn sobre os itens com no máximo n pedidos ao mesmo tempo. */
async function pool(items, n, fn) {
	let i = 0;
	await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

async function load() {
	state.wiki = $('wiki').value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '') || 'pt.wikipedia.org';
	state.tag = $('tag').value.trim() || 'Ronda';
	const onlyUsers = $('usr').value.split(/[|,]/).map(s => s.trim().replace(/_/g, ' ')).filter(Boolean)
		.map(u => u.charAt(0).toUpperCase() + u.slice(1));
	const from = $('de').value ? parseYmd($('de').value) : null;
	const to = new Date(($('ate').value ? parseYmd($('ate').value) : toWall(new Date())).getTime() + DAY - 1000);
	state.fromReal = from && toReal(from); state.toReal = toReal(to);

	const q = new URLSearchParams();
	if (state.wiki !== 'pt.wikipedia.org') q.set('wiki', state.wiki);
	if (state.tag !== 'Ronda') q.set('etiqueta', state.tag);
	if (onlyUsers.length) q.set('usuario', onlyUsers.join('|'));
	if (preset !== null) { if (preset !== 30) q.set('dias', preset); }
	else {
		q.set('de', $('de').value);
		// terminar hoje fica implícito, para o link continuar valendo nos dias seguintes
		if ($('ate').value && $('ate').value !== todayYmd()) q.set('ate', $('ate').value);
	}
	if (UTC) q.set('fuso', 'utc');
	if (LOG) q.set('escala', 'log');
	try { history.replaceState(null, '', String(q) ? '?' + q : location.pathname); } catch (e) {}

	$('go').disabled = true;
	const actions = [];
	const users = new Set(onlyUsers);
	try {
		status('Lendo domínios e a etiqueta…');
		const si = await api({ action: 'query', meta: 'siteinfo', siprop: 'namespaces', list: 'tags', tglimit: 'max', tgprop: 'hitcount|displayname' });
		state.ns = {};
		Object.values(si.query.namespaces).forEach(n => { state.ns[n.id] = n.name || 'Principal'; });
		const t = (si.query.tags || []).find(t => t.name === state.tag);
		if (!t) throw new Error('A etiqueta "' + state.tag + '" não existe em ' + state.wiki + '.');
		state.hitcount = t.hitcount;

		// 1) registros etiquetados
		await fetchLogs(state.fromReal, state.toReal, onlyUsers, users, actions, () => status('Registros: ' + fmt(actions.length) + '…'));

		if (!onlyUsers.length) {
			// 2) mudanças recentes etiquetadas (só para descobrir quem usa)
			const rcFloor = new Date(Date.now() - 30 * DAY);
			if (toReal(to) > rcFloor) {
				status('Procurando usuários nas mudanças recentes…');
				await each({ action: 'query', list: 'recentchanges', rctag: state.tag, rcprop: 'user', rctype: 'edit|new|log', rclimit: 'max' },
					'recentchanges', b => b.forEach(r => r.user && users.add(r.user)));
			}
			// 3) quem carrega o Ronda no próprio common.js
			status('Procurando instalações…');
			state.installs = [];
			try {
				await each({ action: 'query', list: 'search', srsearch: 'insource:"Ronda-loader" intitle:/\\.js/', srnamespace: '2', srlimit: 'max', srprop: '', srwhat: 'text' },
					'search', b => b.forEach(s => {
						const m = /^[^:]+:([^/]+)\/(.+)$/.exec(s.title);
						if (m && !/^Scripts\//.test(m[2])) { state.installs.push(m[1]); users.add(m[1]); }
					}));
				state.installs = [...new Set(state.installs)];
			} catch (e) { state.installs = null; }
		} else state.installs = null;

		// 4) edições etiquetadas de cada usuário
		const list = [...users];
		await fetchEdits(state.fromReal, state.toReal, list, actions,
			(i, n) => status('Edições: ' + fmt(n) + ' (usuários ' + Math.min(i + 50, list.length) + ' de ' + list.length + ')…'));
		actions.sort((a, b) => b.ts - a.ts);
		state.actions = actions;

		// horários por pessoa ficam de fora: com filtro de usuário, o mapa não aparece
		state.perPerson = onlyUsers.length > 0;
		state.loadedAt = new Date();
		// o que depende de consultas extras chega depois, sem segurar a página
		state.run = (state.run || 0) + 1;
		state.filter = null; state.prev = null;
		state.adoption = null; state.adoptionMsg = 'Calculando…';
		state.fates = null; state.fatesMsg = 'Verificando…';
		statusDone();
		render();
		extras(state.run, onlyUsers, list);
	} catch (e) {
		status('Erro: ' + e.message, true);
	} finally {
		$('go').disabled = false;
	}
}
$('ctl').addEventListener('submit', ev => { ev.preventDefault(); load(); });

/* ---------- links ---------- */
const wurl = (title, q) => 'https://' + state.wiki + '/w/index.php?title=' + encodeURIComponent(title.replace(/ /g, '_')) + (q ? '&' + q : '');
const pageLink = t => '<a href="' + esc('https://' + state.wiki + '/wiki/' + encodeURIComponent(t.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':')) + '">' + esc(t) + '</a>';
const contribsLink = u => '<a href="' + esc(wurl('Special:Contributions/' + u, 'tagfilter=' + encodeURIComponent(state.tag))) + '">' + esc(u) + '</a>';

/* ---------- render ---------- */
function render() {
	const A = state.actions;
	A.forEach(a => { a.w = toWall(a.ts); });
	$('out').hidden = false;
	const edits = A.filter(a => a.kind === 'edit');
	const users = new Map();
	A.forEach(a => {
		let u = users.get(a.user);
		if (!u) users.set(a.user, u = { user: a.user, total: 0, edit: 0, log: 0, reversao: 0, aviso: 0, elim: 0, admin: 0, desfeitas: 0, first: a.w, last: a.w });
		if (a.reverted) u.desfeitas++;
		u.total++; u[a.kind]++;
		if (a.cat === 'reversao') u.reversao++;
		if (a.cat === 'aviso') u.aviso++;
		if (a.cat === 'eliminacao') u.elim++;
		if (a.kind === 'log' && a.cat !== 'patrol/patrol') u.admin++;
		if (a.w < u.first) u.first = a.w;
		if (a.w > u.last) u.last = a.w;
	});
	const wFrom = state.fromReal && toWall(state.fromReal), wTo = toWall(state.toReal);
	const start = wFrom || (A.length ? new Date(A[A.length - 1].w.getFullYear(), A[A.length - 1].w.getMonth(), A[A.length - 1].w.getDate()) : toWall(new Date()));
	const days = Math.max(1, Math.round((wTo - start) / DAY));
	const top = [...users.values()].sort((a, b) => b.total - a.total)[0];

	const per = $('de').value ? 'entre ' + parseYmd($('de').value).toLocaleDateString('pt-BR') + ' e ' + parseYmd($('ate').value || ymd(toWall(new Date()))).toLocaleDateString('pt-BR') : 'desde o início';
	$('headline').textContent = A.length
		? fmt(A.length) + ' ações do Ronda, por ' + fmt(users.size) + (users.size === 1 ? ' pessoa' : ' pessoas')
		: 'Nenhuma ação com a etiqueta ' + state.tag;
	$('sub').innerHTML = 'Etiqueta <b>' + esc(state.tag) + '</b> em ' + esc(state.wiki) + ', ' + esc(per) + '.' +
		(top && users.size > 1 ? ' ' + esc(top.user) + ' respondeu por ' + Math.round(top.total / A.length * 100) + '%.' : '');

	state.curDays = days;
	state.cur = metrics(A, days);
	state.kpiExtra = [];
	if (state.installs) state.kpiExtra.push([fmt(state.installs.length), 'instalações no common.js']);
	if (state.hitcount != null && !$('de').value && !$('usr').value) state.kpiExtra.push([Math.round(Math.min(1, A.length / Math.max(1, state.hitcount)) * 100) + '%', 'do total da etiqueta (' + fmt(state.hitcount) + ') encontrado']);
	drawKpis();

	// séries por dia (ou semana)
	const weekly = days > 120;
	const bucket = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); if (weekly) x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getTime(); };
	const series = [];
	const idx = new Map();
	for (let t = bucket(start); t <= wTo.getTime(); t = weekly ? t + 7 * DAY : new Date(new Date(t).setDate(new Date(t).getDate() + 1)).getTime()) {
		idx.set(t, series.length); series.push({ t, edit: 0, log: 0 });
	}
	A.forEach(a => { const i = idx.get(bucket(a.w)); if (i !== undefined) series[i][a.kind]++; });
	state.series = series; state.weekly = weekly; state.bucket = bucket;
	$('chartTitle').textContent = weekly ? 'Ações por semana' : 'Ações por dia';
	drawBars();

	// tipos
	const cats = new Map();
	A.forEach(a => { const key = a.kind + ':' + a.label; const c = cats.get(key) || { label: a.label, kind: a.kind, n: 0 }; c.n++; cats.set(key, c); });
	rows($('types'), [...cats.values()].sort((a, b) => b.n - a.n).map(c => ({ label: c.label, n: c.n, color: c.kind === 'edit' ? 'var(--ed)' : 'var(--lg)', fkey: 'c:' + c.kind + ':' + c.label })), A.length);

	// heatmap (por pessoa, só com opt-in)
	state.heatA = A;
	renderHeat();

	// usuários
	state.userRows = [...users.values()];
	$('usersNote').textContent = users.size + ' usuário(s). Clique no cabeçalho para ordenar e na linha para ver as ações da pessoa; o nome leva às contribuições filtradas pela etiqueta.' +
		(state.installs ? ' ' + state.installs.filter(u => !users.has(u)).length + ' instalação(ões) sem uso no período.' : '');
	drawUsers();
	drawAdoption();
	drawFates();

	// domínios e páginas
	const ns = new Map();
	edits.forEach(e => ns.set(e.ns, (ns.get(e.ns) || 0) + 1));
	rows($('ns'), [...ns.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ label: state.ns[id] ?? String(id), n, color: 'var(--ed)', fkey: 'n:' + id })), edits.length);
	const pg = new Map();
	A.forEach(a => a.title && pg.set(a.title, (pg.get(a.title) || 0) + 1));
	rows($('pages'), [...pg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t, n]) => ({ label: t, html: pageLink(t), n, color: 'var(--mute)', fkey: 'p:' + t })), null);

	// feed (com o filtro escolhido por clique, se houver)
	const f = filterFor(state.filter);
	const F = f ? A.filter(f.test) : A;
	$('feedTitle').textContent = f ? 'Ações: ' + f.label : 'Últimas ações';
	$('feedFilter').innerHTML = f
		? fmt(F.length) + (F.length === 1 ? ' ação' : ' ações') + (F.length > 50 ? ' (as 50 mais recentes abaixo)' : '') + ' · <button type="button" class="linkish" id="clearFilter">limpar filtro</button>'
		: 'Clique num dia, tipo, domínio, página, pessoa, horário ou semana para filtrar esta lista.';
	$('feed').innerHTML = F.length ? F.slice(0, f ? 50 : 20).map(a => {
		const when = a.w.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + (UTC ? ' UTC' : '');
		const link = a.kind === 'edit'
			? '<a href="' + esc(wurl('Special:Diff/' + a.id)) + '">' + esc(a.title) + '</a>'
			: '<a href="' + esc(wurl('Special:Log', 'logid=' + a.id)) + '">' + esc(a.title || a.label) + '</a>';
		return '<li><span class="chip">' + esc(a.label) + '</span>' + link + (a.reverted ? ' <span class="chip chip-desfeita" title="Alguém desfez esta edição depois (etiqueta mw-reverted)">desfeita depois</span>' : '') + ' <span class="small">por ' + esc(a.user) + ' · ' + esc(when) + '</span>' +
			(a.comment ? '<div class="small" style="overflow-wrap:anywhere">' + esc(a.comment.slice(0, 160)) + '</div>' : '') + '</li>';
	}).join('') : '<li class="empty">Nada no período.</li>';
}

/* ---------- números do topo e comparação ---------- */
function metrics(A, days) {
	const edits = A.filter(a => a.kind === 'edit');
	// Qualidade: edições do Ronda que alguém desfez depois (etiqueta mw-reverted)
	const desf = edits.filter(e => e.reverted).length;
	return { edit: edits.length, log: A.length - edits.length, users: new Set(A.map(a => a.user)).size,
		pages: new Set(A.map(a => a.title)).size, perDay: A.length / days, desf, desfPct: edits.length ? desf / edits.length * 100 : null };
}
const num1 = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
function deltaHtml(key) {
	const p = state.prev;
	if (!p) return '';
	if (p.loading) return '<em class="delta">comparando…</em>';
	if (p.error) return '';
	const a = state.cur[key], b = p[key];
	if (a == null || b == null) return '';
	let txt, dir;
	if (key === 'desfPct') { const d = a - b; dir = Math.abs(d) < 0.05 ? 0 : Math.sign(d); txt = (d < 0 ? '−' : '+') + num1(Math.abs(d)) + ' p.p.'; }
	else if (b === 0) { dir = a ? 1 : 0; txt = a ? 'antes: 0' : 'igual'; }
	else { const d = (a - b) / b * 100; dir = Math.abs(d) < 0.5 ? 0 : Math.sign(d); txt = (d < 0 ? '−' : '+') + Math.round(Math.abs(d)) + '%'; }
	// mais uso é bom; mais edições desfeitas, não
	const good = key === 'desfPct' ? dir < 0 : dir > 0;
	const cls = dir === 0 ? 'eq' : good ? 'up' : 'down';
	const prevTxt = key === 'desfPct' ? num1(b) + '%' : key === 'perDay' ? num1(b) : fmt(b);
	return '<em class="delta ' + cls + '" title="Período anterior: ' + esc(prevTxt) + '">' + (dir > 0 ? '▲ ' : dir < 0 ? '▼ ' : '= ') + txt + '</em>';
}
function drawKpis() {
	const c = state.cur;
	if (!c) return;
	const k = [
		[fmt(c.edit), 'edições', 'edit'],
		[fmt(c.log), 'ações de registro', 'log'],
		[fmt(c.users), 'usuários ativos', 'users'],
		[fmt(c.pages), 'páginas tocadas', 'pages'],
		[num1(c.perDay), 'ações por dia', 'perDay']
	];
	if (c.desfPct !== null) k.push([num1(c.desfPct) + '%', 'das edições desfeitas depois (' + fmt(c.desf) + ')', 'desfPct']);
	$('kpis').innerHTML = k.concat(state.kpiExtra || []).map(([v, l, key]) => '<div class="kpi"><b>' + esc(v) + '</b><span>' + esc(l) + '</span>' + (key ? deltaHtml(key) : '') + '</div>').join('');
	const p = state.prev;
	$('kpiNote').textContent = !p ? (state.fromReal ? '' : 'Sem comparação: o período "Tudo" não tem um anterior.')
		: p.error ? 'Não foi possível comparar com o período anterior: ' + p.error
		: p.loading ? 'Buscando o período anterior para comparar…'
		: 'Setas: comparação com os ' + fmt(state.curDays) + ' dias anteriores (' + toWall(p.from).toLocaleDateString('pt-BR') + ' a ' + toWall(p.to).toLocaleDateString('pt-BR') + ').';
}
async function loadPrevious(run, onlyUsers, userList) {
	if (!state.fromReal) return; // "Tudo": não há período anterior
	const len = state.toReal - state.fromReal + 1000;
	const pTo = new Date(state.fromReal.getTime() - 1000), pFrom = new Date(state.fromReal.getTime() - len);
	state.prev = { loading: true }; drawKpis();
	const users = new Set(userList), acts = [];
	await fetchLogs(pFrom, pTo, onlyUsers, users, acts);
	if (run !== state.run) return;
	await fetchEdits(pFrom, pTo, [...users], acts);
	if (run !== state.run) return;
	state.prev = Object.assign(metrics(acts, state.curDays), { from: pFrom, to: pTo });
}
/* Consultas extras, depois que a página principal já apareceu. */
function extras(run, onlyUsers, userList) {
	const alive = () => run === state.run;
	const previous = loadPrevious(run, onlyUsers, userList)
		.catch(e => { if (alive()) state.prev = { error: e.message }; })
		.then(() => { if (alive()) drawKpis(); });
	const fates = loadFates(run)
		.catch(e => { if (alive()) { state.fatesMsg = 'Não foi possível verificar: ' + e.message; drawFates(); } });
	const adoption = loadAdoption(run)
		.catch(e => { if (alive()) { state.adoptionMsg = 'Não foi possível calcular: ' + e.message; drawAdoption(); } });
	// tira do status o aviso de espera, se houve
	Promise.all([previous, fates, adoption]).then(() => { if (alive() && !$('go').disabled) statusDone(); });
}

/* ---------- adoção e retenção ---------- */
const weekOf = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getTime(); };
const ADOPT_MAX = 150;
/* Só interessa o que houve antes do período: o resto já está em state.actions. */
async function loadAdoption(run) {
	const list = (state.userRows || []).slice().sort((a, b) => b.total - a.total);
	if (!list.length) { state.adoptionMsg = 'Ninguém no período.'; drawAdoption(); return; }
	const first = new Map();
	let left = 0;
	if (state.fromReal) { // em "Tudo", o histórico inteiro já foi carregado
		// memo: usuário → [instante da primeira ação, registros também conferidos?]
		const memo = readMemo('primeira');
		const pending = list.filter(u => { const m = memo.get(u.user); return !m || (u.log && !m[1]); });
		const seen = new Map();
		const note = (user, ts) => { const t = +new Date(ts); if (!(seen.get(user) <= t)) seen.set(user, t); };
		const stale = () => { if (run !== state.run) throw new Error('consulta substituída'); };
		/* Dois caminhos, vale o de menos consultas: ler de uma vez o histórico anterior
		   (500 ações por consulta, 50 pessoas por vez) ou perguntar pessoa por pessoa. */
		const older = Math.max(0, (state.hitcount || 0) - state.actions.length);
		const bulk = Math.ceil(older / 500) + Math.ceil(pending.length / 50) + 1 < pending.length;
		const asked = bulk ? pending : pending.slice(0, ADOPT_MAX);
		left = pending.length - asked.length;
		if (bulk) {
			state.adoptionMsg = 'Procurando a primeira vez de cada pessoa com o Ronda…'; drawAdoption();
			const before = iso(new Date(state.fromReal.getTime() - 1000));
			await each({ action: 'query', list: 'logevents', letag: state.tag, lestart: before, lelimit: 'max', leprop: 'user|timestamp' },
				'logevents', b => { stale(); b.forEach(l => l.user && note(l.user, l.timestamp)); });
			for (let i = 0; i < asked.length; i += 50) {
				await each({ action: 'query', list: 'usercontribs', ucuser: asked.slice(i, i + 50).map(u => u.user).join('|'), uctag: state.tag,
					ucstart: before, uclimit: 'max', ucprop: 'timestamp' },
				'usercontribs', b => { stale(); b.forEach(e => note(e.user, e.timestamp)); });
			}
		} else {
			let done = 0;
			await pool(asked, 2, async u => {
				stale();
				const j = await api({ action: 'query', list: 'usercontribs', ucuser: u.user, uctag: state.tag, ucdir: 'newer', uclimit: 1, ucprop: 'timestamp' });
				((j.query && j.query.usercontribs) || []).forEach(e => note(u.user, e.timestamp));
				if (u.log) {
					const k = await api({ action: 'query', list: 'logevents', leuser: u.user, letag: state.tag, ledir: 'newer', lelimit: 1, leprop: 'timestamp' });
					((k.query && k.query.logevents) || []).forEach(l => note(u.user, l.timestamp));
				}
				if (++done % 10 === 0 && run === state.run) { state.adoptionMsg = 'Procurando a primeira vez de cada pessoa com o Ronda… ' + done + ' de ' + asked.length; drawAdoption(); }
			});
		}
		if (run !== state.run) return;
		// quem não tem nada antes do período começou nele
		asked.forEach(u => memo.set(u.user, [Math.min(seen.get(u.user) ?? Infinity, +toReal(u.first)), bulk || u.log > 0]));
		writeMemo('primeira', memo);
		list.forEach(u => { const m = memo.get(u.user); if (m) first.set(u.user, new Date(m[0])); });
	}
	state.adoption = { first, left };
	drawAdoption();
}
function drawAdoption() {
	const ad = state.adoption;
	if (!ad) { $('adocaoNote').textContent = state.adoptionMsg || ''; $('adocao').innerHTML = ''; return; }
	const A = state.actions;
	const firstData = new Map();
	A.forEach(a => { const f = firstData.get(a.user); if (!f || a.ts < f) firstData.set(a.user, a.ts); });
	const firstEver = u => { const x = ad.first.get(u), y = firstData.get(u); return x && x < y ? x : y; };
	const weeks = new Map();
	A.forEach(a => { const t = weekOf(a.w); if (!weeks.has(t)) weeks.set(t, new Set()); weeks.get(t).add(a.user); });
	const ts = [...weeks.keys()].sort((a, b) => a - b);
	const R = ts.map((t, i) => {
		const act = weeks.get(t);
		const novos = [...act].filter(u => weekOf(toWall(firstEver(u))) === t);
		const later = new Set();
		ts.slice(i + 1).forEach(t2 => weeks.get(t2).forEach(u => later.add(u)));
		return { t, ativos: act.size, novos: novos.length, recorrentes: act.size - novos.length, voltaram: novos.filter(u => later.has(u)).length, last: i === ts.length - 1 };
	});
	// quem começou dentro do período e quantos usaram em mais de uma semana
	const weeksOfUser = new Map();
	ts.forEach(t => weeks.get(t).forEach(u => weeksOfUser.set(u, (weeksOfUser.get(u) || 0) + 1)));
	const novosPeriodo = [...firstData.keys()].filter(u => !state.fromReal || firstEver(u) >= state.fromReal);
	const ficaram = novosPeriodo.filter(u => weeksOfUser.get(u) > 1).length;
	$('adocaoNote').textContent = (novosPeriodo.length
		? fmt(novosPeriodo.length) + (novosPeriodo.length === 1 ? ' pessoa usou' : ' pessoas usaram') + ' o Ronda pela primeira vez neste período; ' + fmt(ficaram) + ' (' + Math.round(ficaram / novosPeriodo.length * 100) + '%) ' + (ficaram === 1 ? 'voltou' : 'voltaram') + ' a usar em outra semana.'
		: 'Ninguém usou o Ronda pela primeira vez neste período.') +
		' "Nova" = primeira ação com a etiqueta em todo o histórico. Clique numa semana para ver as ações dela.' + (ad.left ? ' A primeira vez ainda não foi procurada para ' + fmt(ad.left) + ' das pessoas menos ativas, que contam a partir do período.' : '');
	$('adocao').innerHTML = '<thead><tr><th>Semana</th><th class="num">Ativas</th><th class="num">Novas</th><th class="num">Recorrentes</th><th class="num" title="Das novas daquela semana, quantas usaram de novo numa semana seguinte do período">Novas que voltaram</th></tr></thead><tbody>' +
		R.slice().reverse().map(r => '<tr data-fkey="w:' + r.t + '" tabindex="0"' + (state.filter === 'w:' + r.t ? ' class="sel"' : '') + '><td>' + new Date(r.t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) + '</td>' +
			'<td class="num">' + fmt(r.ativos) + '</td><td class="num">' + (r.novos ? fmt(r.novos) : '') + '</td><td class="num">' + (r.recorrentes ? fmt(r.recorrentes) : '') + '</td>' +
			'<td class="num">' + (r.last ? (r.novos ? '<span class="small">cedo para saber</span>' : '') : r.novos ? fmt(r.voltaram) + ' <span class="small">' + Math.round(r.voltaram / r.novos * 100) + '%</span>' : '') + '</td></tr>').join('') + '</tbody>';
}

/* ---------- destino das propostas de eliminação por consenso ---------- */
/* Só PE: a discussão Wikipédia:Páginas para eliminar/<página> criada pelo Ronda continua
   existindo depois que a página é eliminada. ER e ESR ficam de fora porque, eliminada a
   página, a edição que a marcou some das contribuições públicas (só as recusadas sobrariam). */
const PE_TPL = ['Apagar', 'Apagar4'].map(t => 'Template:' + t).join('|');
const FATES = [['eliminada', 'Eliminadas', 'Não existem e foram eliminadas depois da proposta'], ['marcada', 'Ainda marcadas', 'Ainda têm a marcação Apagar (discussão em andamento)'],
	['mantida', 'Mantidas', 'Existem sem a marcação'], ['redir', 'Redirecionadas', 'Viraram redirecionamento'],
	['sumiu', 'Sumiram', 'Não existem, mas não há eliminação registrada depois da proposta (ex.: movidas sem redirecionamento)']];
const pePrefix = () => (state.ns[4] || 'Wikipédia') + ':Páginas para eliminar/';
/* Página proposta a que a ação se refere, se for uma PE do Ronda. */
function peTarget(a) {
	if (a.kind !== 'edit') return null;
	const pre = pePrefix();
	if (a.ns === 4 && a.title.indexOf(pre) === 0) {
		const t = a.title.slice(pre.length);
		return /\/\d+$/.test(t) ? null : t; // "/1", "/2"… são discussões arquivadas
	}
	if (a.cat === 'eliminacao' && a.ns !== 3 && a.ns !== 4 && /consenso|\bPE\b|\bapagar/i.test(a.comment)) return a.title;
	return null;
}
async function loadFates(run) {
	const props = new Map();
	state.actions.forEach(a => { // da mais recente para a mais antiga: vale a última proposta
		const t = peTarget(a);
		if (t && !props.has(t)) props.set(t, { ts: a.ts, fate: null });
	});
	if (!props.size) { state.fates = props; state.fatesMsg = 'Nenhuma proposta de eliminação por consenso no período.'; drawFates(); return; }
	state.fatesMsg = 'Verificando ' + fmt(props.size) + (props.size === 1 ? ' página…' : ' páginas…'); drawFates();
	const titles = [...props.keys()], missing = [];
	for (let i = 0; i < titles.length; i += 50) {
		const j = await api({ action: 'query', prop: 'info|templates', titles: titles.slice(i, i + 50).join('|'), tltemplates: PE_TPL, tllimit: 'max' });
		if (run !== state.run) return;
		const norm = new Map(((j.query && j.query.normalized) || []).map(n => [n.to, n.from]));
		((j.query && j.query.pages) || []).forEach(p => {
			const t = norm.get(p.title) || p.title, o = props.get(t);
			if (!o) return;
			if (p.missing) { o.fate = 'sumiu'; missing.push({ t, title: p.title }); }
			else if (p.templates && p.templates.length) o.fate = 'marcada';
			else if (p.redirect) o.fate = 'redir';
			else o.fate = 'mantida';
		});
	}
	/* Página que não existe mais: eliminada se houver eliminação depois da proposta.
	   memo: título → instante da última eliminação conhecida. */
	const memo = readMemo('eliminada');
	const noteDel = (title, ts) => { const t = +new Date(ts); if (!(memo.get(title) >= t)) memo.set(title, t); };
	state.actions.forEach(a => { if (a.cat === 'delete/delete') noteDel(a.title, a.ts); }); // as feitas com o Ronda já estão aqui
	const unknown = () => missing.filter(m => !(memo.get(m.title) >= +props.get(m.t).ts));
	let open = unknown();
	/* Muitas páginas: lê o registro de eliminações de todos, 500 por consulta, da mais recente
	   até a proposta mais antiga, sem gastar mais que 1/4 das consultas de página por página. */
	let scanned = false;
	if (open.length >= 8) {
		const wanted = new Set(open.map(m => m.title));
		const end = iso(new Date(Math.min(...open.map(m => +props.get(m.t).ts))));
		let cont = {};
		for (let n = Math.floor(open.length / 4); n > 0 && !scanned; n--) {
			const j = await api({ action: 'query', list: 'logevents', leaction: 'delete/delete', leend: end, lelimit: 'max', leprop: 'title|timestamp', ...cont });
			if (run !== state.run) return;
			((j.query && j.query.logevents) || []).forEach(l => { if (wanted.has(l.title)) noteDel(l.title, l.timestamp); });
			if (j.continue) cont = j.continue; else scanned = true;
			if (!unknown().length) break;
		}
		open = scanned ? [] : unknown();
	}
	await pool(open, 2, async m => {
		if (run !== state.run) return;
		const j = await api({ action: 'query', list: 'logevents', letype: 'delete', letitle: m.title, lelimit: 5, leprop: 'timestamp|type' });
		((j.query && j.query.logevents) || []).forEach(l => { if (l.action === 'delete') noteDel(m.title, l.timestamp); });
	});
	if (run !== state.run) return;
	const still = new Set(unknown().map(m => m.t));
	missing.forEach(m => { if (!still.has(m.t)) props.get(m.t).fate = 'eliminada'; });
	writeMemo('eliminada', new Map(missing.filter(m => memo.has(m.title)).map(m => [m.title, memo.get(m.title)])));
	state.fates = props; state.fatesMsg = '';
	drawFates();
}
function drawFates() {
	const F = state.fates;
	const all = F ? [...F.values()].filter(o => o.fate) : [];
	if (!all.length) { $('destinoNote').textContent = state.fatesMsg || ''; $('destino').innerHTML = ''; return; }
	const tot = all.length;
	const cell = fate => {
		const c = fate ? all.filter(o => o.fate === fate).length : tot, key = 'f:' + fate;
		return '<td class="num' + (state.filter === key ? ' sel' : '') + '"' + (c ? ' data-fkey="' + esc(key) + '" tabindex="0"' : '') + '>' +
			(c ? fmt(c) + (fate ? ' <span class="small">' + Math.round(c / tot * 100) + '%</span>' : '') : '') + '</td>';
	};
	$('destinoNote').textContent = fmt(tot) + (tot === 1 ? ' página proposta' : ' páginas propostas') + ' para eliminação por consenso com o Ronda no período (inclusive as adicionais de propostas conjuntas), com a situação de agora. Clique num número para ver as ações.';
	$('destino').innerHTML = '<thead><tr><th class="num">Propostas</th>' + FATES.map(([, l, t]) => '<th class="num" title="' + esc(t) + '">' + l + '</th>').join('') + '</tr></thead><tbody>' +
		'<tr>' + cell('') + FATES.map(([f]) => cell(f)).join('') + '</tr></tbody>';
}

/* ---------- filtro por clique ---------- */
function filterFor(key) {
	if (!key) return null;
	const i = key.indexOf(':'), k = key.slice(0, i), v = key.slice(i + 1);
	const day = t => new Date(t).toLocaleDateString('pt-BR');
	switch (k) {
		case 'd': return { label: (state.weekly ? 'semana de ' : '') + day(+v), test: a => state.bucket(a.w) === +v };
		case 'w': return { label: 'semana de ' + day(+v), test: a => weekOf(a.w) === +v };
		case 'c': { const j = v.indexOf(':'), kind = v.slice(0, j), label = v.slice(j + 1); return { label, test: a => a.kind === kind && a.label === label }; }
		case 'n': return { label: 'domínio ' + (state.ns[v] ?? v), test: a => a.kind === 'edit' && String(a.ns) === v };
		case 'p': return { label: v, test: a => a.title === v };
		case 'u': return { label: v, test: a => a.user === v };
		case 'h': { const [d, h] = v.split(':').map(Number); return { label: WD[d] + ', ' + h + 'h', test: a => a.w.getDay() === d && a.w.getHours() === h }; }
		case 'f': {
			const F = state.fates || new Map();
			return { label: 'PE, ' + (v ? FATES.find(x => x[0] === v)[1].toLowerCase() : 'propostas'),
				test: a => { const t = peTarget(a), o = t && F.get(t); return !!o && (!v || o.fate === v); } };
		}
	}
	return null;
}
function setFilter(key) {
	state.filter = state.filter === key ? null : key; // clicar de novo no mesmo item limpa
	render(); // só redesenha; não consulta a API
	const box = $('feedPanel').getBoundingClientRect();
	if (state.filter && (box.top > innerHeight || box.bottom < 0)) $('feedPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
document.addEventListener('click', e => {
	if (e.target.id === 'clearFilter') { setFilter(state.filter); return; }
	if (e.target.closest('a')) return; // ligações seguem normais
	const el = e.target.closest('[data-fkey]');
	if (el && $('out').contains(el)) setFilter(el.dataset.fkey);
});
document.addEventListener('keydown', e => {
	if (e.key === 'Escape' && state.filter && !e.target.closest('input, select, textarea')) { setFilter(state.filter); return; }
	if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-fkey][tabindex]')) { e.preventDefault(); setFilter(e.target.dataset.fkey); }
});

function rows(el, items, total) {
	if (!items.length) { el.innerHTML = '<div class="empty">Sem dados.</div>'; return; }
	const max = Math.max(...items.map(i => i.n));
	el.innerHTML = items.map(i => '<div class="row' + (i.fkey && state.filter === i.fkey ? ' sel' : '') + '"' + (i.fkey ? ' data-fkey="' + esc(i.fkey) + '" tabindex="0" role="button"' : '') + '><span class="lab" title="' + esc(i.label) + '">' + (i.html || esc(i.label)) + '</span>' +
		'<span class="bar"><i style="width:' + (scale(i.n, max) * 100).toFixed(1) + '%;background:' + i.color + '"></i></span>' +
		'<span class="num">' + fmt(i.n) + (total ? ' <span class="small">' + Math.round(i.n / total * 100) + '%</span>' : '') + '</span></div>').join('');
}

const UCOLS = [['user', 'Usuário'], ['total', 'Total'], ['edit', 'Edições'], ['log', 'Registros'], ['reversao', 'Reversões'], ['aviso', 'Avisos'], ['elim', 'Prop. eliminação'], ['admin', 'Ações admin.'], ['desfeitas', 'Desfeitas depois'], ['last', 'Última ação']];
function drawUsers() {
	const key = state.sortKey;
	const r = state.userRows.slice().sort((a, b) => key === 'user' ? a.user.localeCompare(b.user, 'pt') : (b[key] - a[key]) || b.total - a.total);
	$('users').innerHTML = '<thead><tr>' + UCOLS.map(([k, l]) => '<th data-k="' + k + '" class="' + (k === key ? 'on' : '') + (k !== 'user' ? ' num' : '') + '">' + l + '</th>').join('') + '</tr></thead><tbody>' +
		(r.length ? r.map(u => '<tr data-fkey="' + esc('u:' + u.user) + '" tabindex="0"' + (state.filter === 'u:' + u.user ? ' class="sel"' : '') + '><td>' + contribsLink(u.user) + '</td>' + UCOLS.slice(1, -1).map(([k]) => '<td class="num">' + (u[k] ? fmt(u[k]) + (k === 'desfeitas' && u.edit ? ' <span class="small">' + Math.round(u[k] / u.edit * 100) + '%</span>' : '') : '') + '</td>').join('') +
			'<td class="num">' + esc(u.last.toLocaleDateString('pt-BR')) + '</td></tr>').join('') : '<tr><td colspan="10" class="empty">Ninguém no período.</td></tr>') + '</tbody>';
}
$('users').addEventListener('click', e => { const th = e.target.closest('th[data-k]'); if (th) { state.sortKey = th.dataset.k; drawUsers(); } });

/* ---------- gráfico de barras ---------- */
const svg = $('bars'), tip = $('tip');
/* Na escala logarítmica a altura da barra é log(1+total)/log(1+topo); as partes
   (edições e registros) dividem essa altura na proporção de cada uma no total do dia. */
function drawBars() {
	const S = state.series || [];
	const W = svg.clientWidth, H = svg.clientHeight;
	if (!W || !S.length) return;
	const narrow = W < 520, m = { l: 36, r: 8, t: 10, b: 26 };
	const max = Math.max(1, ...S.map(s => s.edit + s.log));
	const step = Math.pow(10, Math.floor(Math.log10(max))), nice = Math.ceil(max / step) * step;
	const iw = W - m.l - m.r, ih = H - m.t - m.b, bw = iw / S.length, gap = bw > 6 ? Math.min(4, bw * 0.2) : 0.5;
	const y = v => m.t + ih - scale(v, nice) * ih;
	let g = '';
	let ticks = narrow ? [0, nice] : [0, nice / 2, nice];
	if (LOG) {
		// 0, 1, 10, 100… até o topo (no celular, só 0 e o topo)
		ticks = [0];
		if (!narrow) for (let p = 1; p < nice; p *= 10) ticks.push(p);
		ticks.push(nice);
	}
	ticks.forEach(v => { g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--line)"/>' +
		'<text x="' + (m.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="11" fill="var(--mute)">' + fmt(v) + '</text>'; });
	const every = Math.ceil(S.length / (narrow ? 4 : 8));
	S.forEach((s, i) => {
		const x = m.l + i * bw + gap / 2, w = Math.max(1, bw - gap), r = Math.min(4, w / 2);
		if (state.filter === 'd:' + s.t) g += '<rect x="' + (m.l + i * bw) + '" y="' + m.t + '" width="' + bw + '" height="' + ih + '" rx="4" fill="var(--accent-dim)"/>';
		// topo da pilha pela escala; a divisão entre as partes é proporcional ao total
		const yl = y(s.edit + s.log), ye = y(0) - (y(0) - yl) * (s.edit / ((s.edit + s.log) || 1));
		if (s.edit) g += '<path d="' + topRounded(x, ye, w, y(0) - ye, s.log ? 0 : r) + '" fill="var(--ed)"/>';
		if (s.log) g += '<path d="' + topRounded(x, yl, w, ye - yl - (s.edit ? 2 : 0), r) + '" fill="var(--lg)"/>';
		if (i % every === 0) g += '<text x="' + (x + w / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="var(--mute)">' + new Date(s.t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + '</text>';
		g += '<rect x="' + (m.l + i * bw) + '" y="' + m.t + '" width="' + bw + '" height="' + ih + '" fill="transparent" data-i="' + i + '" data-fkey="d:' + s.t + '"/>';
	});
	// versões do Ronda (CHANGELOG): linha nas x.y.0; todas aparecem na dica do dia
	const at = new Map(S.map((s, i) => [s.t, i]));
	const rel = new Map();
	if (state.bucket && state.tag === 'Ronda') releases.forEach(r => {
		const i = at.get(state.bucket(r.d));
		if (i === undefined) return;
		if (!rel.has(i)) rel.set(i, []);
		rel.get(i).push(r.v);
	});
	state.relAt = rel;
	let lastX = -1e9, anyLine = false;
	[...rel.keys()].sort((a, b) => a - b).forEach(i => {
		const minors = rel.get(i).filter(v => /\.0$/.test(v));
		if (!minors.length) return;
		anyLine = true;
		const x = m.l + i * bw + bw / 2;
		g += '<line x1="' + x + '" x2="' + x + '" y1="' + m.t + '" y2="' + y(0) + '" stroke="var(--text)" stroke-opacity=".45" stroke-dasharray="3 3" pointer-events="none"/>';
		if (x - lastX > 38) {
			g += '<text x="' + (x + 4) + '" y="' + (m.t + 10) + '" font-size="10" fill="var(--mute)" pointer-events="none">' + minors.map(v => v.replace(/\.0$/, '')).join(', ') + '</text>';
			lastX = x;
		}
	});
	if ($('relKey')) $('relKey').hidden = !anyLine;
	svg.innerHTML = g;
	state.geom = { m, bw };
}
function topRounded(x, y, w, h, r) {
	if (h <= 0) return '';
	r = Math.min(r, h);
	return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
}
svg.addEventListener('mousemove', e => {
	const i = e.target.dataset && e.target.dataset.i;
	if (i === undefined) { tip.style.display = 'none'; return; }
	const s = state.series[i], d = new Date(s.t);
	const lab = state.weekly ? 'semana de ' + d.toLocaleDateString('pt-BR') : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
	const vs = state.relAt && state.relAt.get(Number(i));
	tip.textContent = lab + ' — ' + s.edit + (s.edit === 1 ? ' edição, ' : ' edições, ') + s.log + (s.log === 1 ? ' registro' : ' registros') + (vs ? ' · versão ' + vs.slice().reverse().join(', ') : '');
	tip.style.display = 'block';
	const box = $('fig').getBoundingClientRect();
	let x = e.clientX - box.left + 12; if (x + tip.offsetWidth > box.width) x = e.clientX - box.left - tip.offsetWidth - 12;
	tip.style.left = Math.max(0, x) + 'px'; tip.style.top = Math.max(0, e.clientY - box.top - 36) + 'px';
});
svg.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
const barsRO = new ResizeObserver(drawBars); barsRO.observe(svg);

/* ---------- versões do Ronda ---------- */
const releases = [];
fetch('https://raw.githubusercontent.com/LittSun/Ronda/main/CHANGELOG.md').then(r => r.ok ? r.text() : '').then(t => {
	// "## 0.18.0 — 11/12/2026" (ou "10 e 11/11/2026": vale a última data)
	t.split('\n').forEach(line => {
		const m = /^##\s+(\d+\.\d+\.\d+)\s+—.*?(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(line);
		if (m) releases.push({ v: m[1], d: new Date(+m[4], +m[3] - 1, +m[2]) });
	});
	drawBars();
}).catch(() => {});

/* ---------- exportar ---------- */
function csv() {
	const q = csvCell;
	return ['tipo,data_utc,usuario,pagina,categoria,resumo,id,desfeita_depois'].concat(state.actions.map(a =>
		[a.kind === 'edit' ? 'edição' : 'registro', a.ts.toISOString(), a.user, a.title, a.label, a.comment, a.id,
			a.kind === 'edit' ? (a.reverted ? 'sim' : 'não') : ''].map(q).join(','))).join('\n');
}
$('csv').addEventListener('click', () => {
	const a = document.createElement('a');
	a.href = URL.createObjectURL(new Blob(['﻿' + csv()], { type: 'text/csv' }));
	a.download = 'ronda-' + ($('de').value || 'inicio') + '_' + ($('ate').value || ymd(toWall(new Date()))) + (UTC ? '_utc' : '') + '.csv';
	a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
async function copy(text, btn) {
	const old = btn.textContent;
	try { await navigator.clipboard.writeText(text); btn.textContent = 'Copiado'; } catch (e) { btn.textContent = 'Não foi possível copiar'; }
	setTimeout(() => { btn.textContent = old; }, 1600);
}
$('copy').addEventListener('click', e => copy(csv(), e.currentTarget));
$('link').addEventListener('click', e => copy(location.href, e.currentTarget));

load();
