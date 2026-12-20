// Servidor estático simples para desenvolvimento e testes, sem dependências.
// Uso: node scripts/serve.mjs [pasta] [porta]   (padrão: dist, 8080)
// Aplica as regras do _headers (como o Cloudflare Pages). Com CSP_ENFORCE=1,
// a CSP em modo Report-Only passa a bloquear de verdade (usado nos testes).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'dist');
const port = Number(process.argv[3] || process.env.PORT || 8080);
const enforceCsp = process.env.CSP_ENFORCE === '1';

const types = {
	'.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
	'.json': 'application/json; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon',
	'.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
};

/* Lê o _headers no formato do Cloudflare Pages: linha sem recuo = padrão de URL,
   linhas recuadas = "Nome: valor". */
function loadHeaderRules() {
	const file = path.join(root, '_headers');
	if (!fs.existsSync(file)) return [];
	const text = fs.readFileSync(file, 'utf8');
	// Na pasta do código-fonte o _headers ainda tem {{marcadores}}: só vale no dist.
	if (text.includes('{{')) return [];
	const rules = [];
	for (const line of text.split('\n')) {
		if (!line.trim() || line.trim().startsWith('#')) continue;
		if (!/^\s/.test(line)) {
			const re = new RegExp('^' + line.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
			rules.push({ re, headers: [] });
		} else if (rules.length) {
			const i = line.indexOf(':');
			let name = line.slice(0, i).trim();
			if (enforceCsp && name === 'Content-Security-Policy-Report-Only') name = 'Content-Security-Policy';
			rules.at(-1).headers.push([name, line.slice(i + 1).trim()]);
		}
	}
	return rules;
}

const rules = loadHeaderRules();

http
	.createServer((req, res) => {
		const url = new URL(req.url, 'http://localhost');
		let rel = decodeURIComponent(url.pathname);
		let file = path.join(root, rel);
		if (!file.startsWith(root)) {
			res.writeHead(403).end();
			return;
		}
		if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
			if (!rel.endsWith('/')) {
				res.writeHead(308, { Location: `${rel}/${url.search}` }).end();
				return;
			}
			file = path.join(file, 'index.html');
		}
		let status = 200;
		if (!fs.existsSync(file)) {
			status = 404;
			file = path.join(root, '404.html');
			rel = '/404.html';
		}
		const headers = { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' };
		for (const rule of rules) if (rule.re.test(url.pathname)) for (const [k, v] of rule.headers) headers[k] = v;
		res.writeHead(status, headers);
		res.end(fs.readFileSync(file));
	})
	.listen(port, () => console.log(`Servindo ${root} em http://localhost:${port}`));
