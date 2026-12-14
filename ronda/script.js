{
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true});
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
const REVERT = ['mw-rollback', 'mw-undo', 'mw-manual-revert'];
const EDIT_CATS = {
	reversao: 'Reversões', aviso: 'Avisos e notificações', eliminacao: 'Propostas de eliminação',
	marcacao: 'Marcações de manutenção', pedido: 'Pedidos (domínio Wikipédia)', criacao: 'Páginas criadas', outra: 'Outras edições'
};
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
			return '<div style="--i:' + pct + '%" title="' + WD[d] + ' ' + hr + 'h: ' + fmt(n) + (n === 1 ? ' ação' : ' ações') + '"></div>';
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
async function api(params) {
	const url = 'https://' + state.wiki + '/w/api.php?' + new URLSearchParams(Object.assign({ format: 'json', formatversion: '2', origin: '*' }, params));
	for (let attempt = 0; ; attempt++) {
		const r = await fetch(url);
		if (r.ok) {
			const j = await r.json();
			if (j.error) throw new Error(j.error.info || j.error.code);
			return j;
		}
		if (attempt >= 2 || (r.status !== 429 && r.status < 500)) throw new Error('HTTP ' + r.status);
		await new Promise(res => setTimeout(res, 1500 * (attempt + 1)));
	}
}
async function each(params, listKey, onBatch) {
	let cont = {};
	for (;;) {
		const j = await api(Object.assign({}, params, cont));
		onBatch((j.query && j.query[listKey]) || []);
		if (!j.continue) break;
		cont = j.continue;
	}
}
const iso = d => d.toISOString().replace(/\.\d+Z$/, 'Z');

function classifyEdit(e) {
	const tags = e.tags || [], c = e.comment || '';
	if (tags.some(t => REVERT.includes(t)) || /^(Revertidas|Revertid[ao]|Desfeit|Reversão|Desfazendo)/i.test(c)) return 'reversao';
	if (e.ns === 3) return 'aviso';
	if (/\b(ER|ESR)\b|eliminação|apagar|impugna|\bPE\b/i.test(c)) return 'eliminacao';
	if (e.ns === 4) return 'pedido';
	if (e.new) return 'criacao';
	if (/manuten|esboço|fusão|redireciona|wikifica|sem[- ]fontes|\{\{/i.test(c)) return 'marcacao';
	return 'outra';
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
		const lp = { action: 'query', list: 'logevents', letag: state.tag, lelimit: 'max', leprop: 'ids|title|type|user|timestamp|comment|details|tags' };
		lp.lestart = iso(toReal(to)); if (from) lp.leend = iso(toReal(from));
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
			status('Registros: ' + fmt(actions.length) + '…');
		});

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
		let edits = 0;
		for (let i = 0; i < list.length; i += 50) {
			const up = { action: 'query', list: 'usercontribs', ucuser: list.slice(i, i + 50).join('|'), uctag: state.tag, uclimit: 'max',
				ucprop: 'ids|title|timestamp|comment|sizediff|flags|tags' };
			up.ucstart = iso(toReal(to)); if (from) up.ucend = iso(toReal(from));
			await each(up, 'usercontribs', b => {
				b.forEach(e => {
					const cat = classifyEdit(e);
					actions.push({ kind: 'edit', ts: new Date(e.timestamp), user: e.user, title: e.title, ns: e.ns, cat,
						label: EDIT_CATS[cat], comment: e.comment || '', id: e.revid, diff: e.sizediff, isNew: !!e.new,
						// o MediaWiki marca com mw-reverted a edição que alguém desfez depois
						reverted: (e.tags || []).includes('mw-reverted') });
					edits++;
				});
				status('Edições: ' + fmt(edits) + ' (usuários ' + Math.min(i + 50, list.length) + ' de ' + list.length + ')…');
			});
		}
		actions.sort((a, b) => b.ts - a.ts);
		state.actions = actions;

		// horários por pessoa ficam de fora: com filtro de usuário, o mapa não aparece
		state.perPerson = onlyUsers.length > 0;
		state.loadedAt = new Date();
		statusDone();
		render();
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
	const edits = A.filter(a => a.kind === 'edit'), logs = A.filter(a => a.kind === 'log');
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
	const pagesSet = new Set(A.map(a => a.title));
	const top = [...users.values()].sort((a, b) => b.total - a.total)[0];

	const per = $('de').value ? 'entre ' + parseYmd($('de').value).toLocaleDateString('pt-BR') + ' e ' + parseYmd($('ate').value || ymd(toWall(new Date()))).toLocaleDateString('pt-BR') : 'desde o início';
	$('headline').textContent = A.length
		? fmt(A.length) + ' ações do Ronda, por ' + fmt(users.size) + (users.size === 1 ? ' pessoa' : ' pessoas')
		: 'Nenhuma ação com a etiqueta ' + state.tag;
	$('sub').innerHTML = 'Etiqueta <b>' + esc(state.tag) + '</b> em ' + esc(state.wiki) + ', ' + esc(per) + '.' +
		(top && users.size > 1 ? ' ' + esc(top.user) + ' respondeu por ' + Math.round(top.total / A.length * 100) + '%.' : '');

	const k = [
		[fmt(edits.length), 'edições'],
		[fmt(logs.length), 'ações de registro'],
		[fmt(users.size), 'usuários ativos'],
		[fmt(pagesSet.size), 'páginas tocadas'],
		[(A.length / days).toLocaleString('pt-BR', { maximumFractionDigits: 1 }), 'ações por dia']
	];
	// Qualidade: edições do Ronda que alguém desfez depois (etiqueta mw-reverted)
	const desfeitas = edits.filter(e => e.reverted).length;
	if (edits.length) k.push([(desfeitas / edits.length * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%', 'das edições desfeitas depois (' + fmt(desfeitas) + ')']);
	if (state.installs) k.push([fmt(state.installs.length), 'instalações no common.js']);
	if (state.hitcount != null && !$('de').value && !$('usr').value) k.push([Math.round(Math.min(1, A.length / Math.max(1, state.hitcount)) * 100) + '%', 'do total da etiqueta (' + fmt(state.hitcount) + ') encontrado']);
	$('kpis').innerHTML = k.map(([v, l]) => '<div class="kpi"><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>').join('');

	// séries por dia (ou semana)
	const weekly = days > 120;
	const bucket = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); if (weekly) x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getTime(); };
	const series = [];
	const idx = new Map();
	for (let t = bucket(start); t <= wTo.getTime(); t = weekly ? t + 7 * DAY : new Date(new Date(t).setDate(new Date(t).getDate() + 1)).getTime()) {
		idx.set(t, series.length); series.push({ t, edit: 0, log: 0 });
	}
	A.forEach(a => { const i = idx.get(bucket(a.w)); if (i !== undefined) series[i][a.kind]++; });
	state.series = series; state.weekly = weekly;
	$('chartTitle').textContent = weekly ? 'Ações por semana' : 'Ações por dia';
	drawBars();

	// tipos
	const cats = new Map();
	A.forEach(a => { const key = a.kind + ':' + a.label; const c = cats.get(key) || { label: a.label, kind: a.kind, n: 0 }; c.n++; cats.set(key, c); });
	rows($('types'), [...cats.values()].sort((a, b) => b.n - a.n).map(c => ({ label: c.label, n: c.n, color: c.kind === 'edit' ? 'var(--ed)' : 'var(--lg)' })), A.length);

	// heatmap (por pessoa, só com opt-in)
	state.heatA = A;
	renderHeat();

	// usuários
	state.userRows = [...users.values()];
	$('usersNote').textContent = users.size + ' usuário(s). Clique no cabeçalho para ordenar; o nome leva às contribuições filtradas pela etiqueta.' +
		(state.installs ? ' ' + state.installs.filter(u => !users.has(u)).length + ' instalação(ões) sem uso no período.' : '');
	drawUsers();

	// domínios e páginas
	const ns = new Map();
	edits.forEach(e => ns.set(e.ns, (ns.get(e.ns) || 0) + 1));
	rows($('ns'), [...ns.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ label: state.ns[id] ?? String(id), n, color: 'var(--ed)' })), edits.length);
	const pg = new Map();
	A.forEach(a => a.title && pg.set(a.title, (pg.get(a.title) || 0) + 1));
	rows($('pages'), [...pg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t, n]) => ({ label: t, html: pageLink(t), n, color: 'var(--mute)' })), null);

	// feed
	$('feed').innerHTML = A.length ? A.slice(0, 20).map(a => {
		const when = a.w.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + (UTC ? ' UTC' : '');
		const link = a.kind === 'edit'
			? '<a href="' + esc(wurl('Special:Diff/' + a.id)) + '">' + esc(a.title) + '</a>'
			: '<a href="' + esc(wurl('Special:Log', 'logid=' + a.id)) + '">' + esc(a.title || a.label) + '</a>';
		return '<li><span class="chip">' + esc(a.label) + '</span>' + link + (a.reverted ? ' <span class="chip chip-desfeita" title="Alguém desfez esta edição depois (etiqueta mw-reverted)">desfeita depois</span>' : '') + ' <span class="small">por ' + esc(a.user) + ' · ' + esc(when) + '</span>' +
			(a.comment ? '<div class="small" style="overflow-wrap:anywhere">' + esc(a.comment.slice(0, 160)) + '</div>' : '') + '</li>';
	}).join('') : '<li class="empty">Nada no período.</li>';
}

function rows(el, items, total) {
	if (!items.length) { el.innerHTML = '<div class="empty">Sem dados.</div>'; return; }
	const max = Math.max(...items.map(i => i.n));
	el.innerHTML = items.map(i => '<div class="row"><span class="lab" title="' + esc(i.label) + '">' + (i.html || esc(i.label)) + '</span>' +
		'<span class="bar"><i style="width:' + (scale(i.n, max) * 100).toFixed(1) + '%;background:' + i.color + '"></i></span>' +
		'<span class="num">' + fmt(i.n) + (total ? ' <span class="small">' + Math.round(i.n / total * 100) + '%</span>' : '') + '</span></div>').join('');
}

const UCOLS = [['user', 'Usuário'], ['total', 'Total'], ['edit', 'Edições'], ['log', 'Registros'], ['reversao', 'Reversões'], ['aviso', 'Avisos'], ['elim', 'Prop. eliminação'], ['admin', 'Ações admin.'], ['desfeitas', 'Desfeitas depois'], ['last', 'Última ação']];
function drawUsers() {
	const key = state.sortKey;
	const r = state.userRows.slice().sort((a, b) => key === 'user' ? a.user.localeCompare(b.user, 'pt') : (b[key] - a[key]) || b.total - a.total);
	$('users').innerHTML = '<thead><tr>' + UCOLS.map(([k, l]) => '<th data-k="' + k + '" class="' + (k === key ? 'on' : '') + (k !== 'user' ? ' num' : '') + '">' + l + '</th>').join('') + '</tr></thead><tbody>' +
		(r.length ? r.map(u => '<tr><td>' + contribsLink(u.user) + '</td>' + UCOLS.slice(1, -1).map(([k]) => '<td class="num">' + (u[k] ? fmt(u[k]) + (k === 'desfeitas' && u.edit ? ' <span class="small">' + Math.round(u[k] / u.edit * 100) + '%</span>' : '') : '') + '</td>').join('') +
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
		// topo da pilha pela escala; a divisão entre as partes é proporcional ao total
		const yl = y(s.edit + s.log), ye = y(0) - (y(0) - yl) * (s.edit / ((s.edit + s.log) || 1));
		if (s.edit) g += '<path d="' + topRounded(x, ye, w, y(0) - ye, s.log ? 0 : r) + '" fill="var(--ed)"/>';
		if (s.log) g += '<path d="' + topRounded(x, yl, w, ye - yl - (s.edit ? 2 : 0), r) + '" fill="var(--lg)"/>';
		if (i % every === 0) g += '<text x="' + (x + w / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="var(--mute)">' + new Date(s.t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + '</text>';
		g += '<rect x="' + (m.l + i * bw) + '" y="' + m.t + '" width="' + bw + '" height="' + ih + '" fill="transparent" data-i="' + i + '"/>';
	});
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
	tip.textContent = lab + ' — ' + s.edit + ' edições, ' + s.log + ' registros';
	tip.style.display = 'block';
	const box = $('fig').getBoundingClientRect();
	let x = e.clientX - box.left + 12; if (x + tip.offsetWidth > box.width) x = e.clientX - box.left - tip.offsetWidth - 12;
	tip.style.left = Math.max(0, x) + 'px'; tip.style.top = Math.max(0, e.clientY - box.top - 36) + 'px';
});
svg.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
const barsRO = new ResizeObserver(drawBars); barsRO.observe(svg);

/* ---------- exportar ---------- */
function csv() {
	const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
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
}
