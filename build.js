const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const crypto = require("crypto");

const source = ".";
const output = "dist";

const ignoredDirectories = [
    "node_modules",
    ".git",
    "dist"
];

// Só vai para o site o que é do site. Antes, tudo fora das pastas acima era
// publicado (build.js, package.json, .vscode/, README...).
const publishedExtensions = [
    ".html", ".css", ".js", ".json",
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".svg",
    ".woff", ".woff2", ".ttf", ".otf", ".txt"
];
const publishedNames = ["_headers"];
const excludedPaths = [
    /^\./,                      // .gitignore, .github/, .vscode/ ...
    /^build\.js$/,
    /^package(-lock)?\.json$/,
    /^biome\.json$/,
    /^playwright\.config\./,
    /^(tests|scripts|test-results|playwright-report)\//
];

function isPublished(relativePath) {
    const rel = relativePath.split(path.sep).join("/");
    if (excludedPaths.some(re => re.test(rel))) return false;
    return publishedNames.includes(rel) ||
        publishedExtensions.includes(path.extname(rel).toLowerCase());
}

const binaryExtensions = [
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".ico",
    ".svg",
    ".pdf",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".mp3",
    ".mp4",
    ".wav",
    ".zip"
];

function walk(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const fullPath = path.join(dir, entry.name);

        if (
            entry.isDirectory() &&
            ignoredDirectories.includes(entry.name)
        ) {
            return [];
        }

        return entry.isDirectory()
            ? walk(fullPath)
            : [fullPath];
    });
}

function getGitCommit() {
    try {
        return execSync("git rev-parse --short HEAD")
            .toString()
            .trim();
    } catch {
        return "unknown";
    }
}

function getGitBranch() {
    try {
        return execSync("git branch --show-current")
            .toString()
            .trim();
    } catch {
        return "unknown";
    }
}

function getGitDate() {
    try {
        return execSync("git log -1 --format=%cI")
            .toString()
            .trim();
    } catch {
        return new Date().toISOString();
    }
}

// --- Cabeçalho/rodapé embutidos ----------------------------------------
// As transições entre páginas (View Transitions) fotografam a página nova
// no primeiro quadro. Se o cabeçalho só chegar depois via fetch (loader.js),
// a foto sai sem ele. Por isso o build embute header/footer no HTML.

const sharedHeader = fs.readFileSync("shared/header.html", "utf8");
const sharedFooter = fs.readFileSync("shared/footer.html", "utf8");
const pagesConfig = JSON.parse(fs.readFileSync("shared/pages.json", "utf8"));

// Aplica o tema salvo antes da primeira pintura (evita piscar o tema escuro
// para quem usa o claro, inclusive durante a transição). Espelha theme.js.
const themeBootScript =
    "<script>try{var t=localStorage.getItem('lsbunkr-theme');" +
    "if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';" +
    "if(t==='light')document.documentElement.classList.add('light')}catch(e){}</script>";

function escapeHTML(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function pagePathFor(relativePath) {
    const urlPath = "/" + relativePath.split(path.sep).join("/");
    return urlPath.replace(/index\.html$/, "").replace(/\/$/, "") || "/";
}

function pageHeaderFor(relativePath, content) {
    const config = pagesConfig[pagePathFor(relativePath)];

    // Mesmo fallback do loader.js: <title> e meta description (já em HTML).
    const title = config
        ? escapeHTML(config.title)
        : (content.match(/<title>([^<]*)<\/title>/i)?.[1] || "lsbunkr");
    const subtitle = config
        ? escapeHTML(config.subtitle)
        : (content.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1] ||
            "página pessoal · experimentos · ferramentas");

    // Marca no menu a página atual (o loader.js faz o mesmo sem build).
    const section = "/" + (pagePathFor(relativePath).split("/")[1] || "");
    return sharedHeader
        .replace(/\{\{pageTitle\}\}/g, title)
        .replace(/\{\{pageSubtitle\}\}/g, subtitle)
        .replace(new RegExp(`(<a href="${section === "/" ? "/" : section + "/"}")`), '$1 aria-current="page"');
}

function inlineSiteShell(relativePath, content) {
    if (relativePath.startsWith("shared" + path.sep)) return content;

    const hasShell = /<div id="site-(header|footer)">\s*<\/div>/.test(content);
    if (!hasShell) return content;

    return content
        .replace(/<div id="site-header">\s*<\/div>/,
            () => `<div id="site-header">${pageHeaderFor(relativePath, content)}</div>`)
        .replace(/<div id="site-footer">\s*<\/div>/,
            () => `<div id="site-footer">${sharedFooter}</div>`)
        .replace(/<\/head>/i, () => `${themeBootScript}\n</head>`);
}

async function build() {
    console.log("Iniciando build...");

    fs.rmSync(output, {
        recursive: true,
        force: true
    });

    const commit = getGitCommit();
    const branch = getGitBranch();
    const gitDate = getGitDate();
    const buildDate = new Date().toISOString();

    const version = {
        commit,
        branch,
        gitDate,
        buildDate
    };

    const hasBranch = branch && branch !== "unknown";
    const versionLabel = `${commit}${hasBranch ? ` (${branch})` : ""} · ${new Date(buildDate).toLocaleDateString("pt-BR")}`;

    const repoUrl = "https://github.com/LittSun/lsbunkr";
    const versionLink = commit !== "unknown"
        ? `<a href="${repoUrl}/commit/${commit}" target="_blank" rel="noopener">${versionLabel}</a>`
        : versionLabel;

    const files = walk(source).filter(file => isPublished(path.relative(source, file)));
    const inlineScriptHashes = new Set();
    let headersTemplate = null;

    for (const file of files) {
        const relativePath = path.relative(source, file);

        // _headers é gerado no fim, com os hashes dos scripts embutidos (CSP).
        if (relativePath === "_headers") {
            headersTemplate = fs.readFileSync(file, "utf8");
            continue;
        }
        const destination = path.join(output, relativePath);

        fs.mkdirSync(path.dirname(destination), {
            recursive: true
        });

        const extension = path.extname(file).toLowerCase();

        if (binaryExtensions.includes(extension)) {
            fs.copyFileSync(file, destination);
            continue;
        }

        let content = fs.readFileSync(file, "utf8");

        if (extension === ".html") {

            content = inlineSiteShell(relativePath, content)
                .replace(/\{\{\s*BUILD_VERSION_LINK\s*\}\}/g, versionLink)
                .replace(/\{\{\s*BUILD_VERSION\s*\}\}/g, versionLabel)
                .replace(/\{\{\s*BUILD_COMMIT\s*\}\}/g, commit)
                .replace(/\{\{\s*BUILD_DATE\s*\}\}/g, new Date(buildDate).toLocaleDateString("pt-BR"))
                // Versiona os .js/.css locais (?v=commit): a cada deploy o navegador
                // busca de novo e não junta HTML novo com script antigo (ou o contrário).
                .replace(/(<(?:script|link)\b[^>]*?\b(?:src|href)=")((?!https?:|\/\/)[^"?#]+\.(?:js|css))(")/g,
                    (m, pre, url, post) => `${pre}${url}?v=${commit}${post}`);

            const { minify: minifyHTML } =
                require("html-minifier-terser");

            const minified = await minifyHTML(content, {
                collapseWhitespace: true,
                removeComments: true,
                // Desligado: apagaria type="text" dos campos, e o CSS/JS
                // seleciona por input[type=text].
                removeRedundantAttributes: false,
                removeScriptTypeAttributes: true,
                removeStyleLinkTypeAttributes: true,
                useShortDoctype: true,
                minifyCSS: true,
                minifyJS: true
            });

            for (const [, code] of minified.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
                inlineScriptHashes.add(crypto.createHash("sha256").update(code).digest("base64"));
            }

            fs.writeFileSync(destination, minified);
        }

        else if (extension === ".css") {
            const CleanCSS = require("clean-css");

            const minified = new CleanCSS({
                level: 2,
                // mantém @import "../styles.css" como está (o ubx usa); tentar
                // embuti-lo falhava e o arquivo saía sem minificar
                inline: ["none"]
            }).minify(content);

            if (minified.errors.length > 0) {
                console.error(
                    `Erro ao minificar CSS: ${file}`
                );

                console.error(minified.errors);

                fs.writeFileSync(destination, content);
            } else {
                fs.writeFileSync(
                    destination,
                    minified.styles
                );
            }
        }

        else if (extension === ".js" && /\.min\.js$/.test(file)) {
            // bibliotecas de terceiros já minificadas (vendor/)
            fs.writeFileSync(destination, content);
        }

        else if (extension === ".js") {
            const { minify: minifyJS } =
                require("terser");

            // Módulos (import/export): os imports locais também levam ?v=commit,
            // senão o cache longo (_headers) poderia juntar módulos de versões diferentes.
            const isModule = /^\s*(import|export)\b/m.test(content);
            if (isModule) {
                content = content.replace(
                    /(\b(?:import|export)\b[^'";]*?\bfrom\s*|\bimport\s*)(['"])((?:\.{1,2}\/|\/)[^'"?#]+\.js)\2/g,
                    (m, pre, quote, url) => `${pre}${quote}${url}?v=${commit}${quote}`);
            }

            const result = await minifyJS(content, {
                compress: true,
                mangle: true,
                module: isModule
            });

            if (result.error) {
                console.error(
                    `Erro ao minificar JavaScript: ${file}`
                );

                console.error(result.error);

                fs.writeFileSync(destination, content);
            } else {
                fs.writeFileSync(
                    destination,
                    result.code
                );
            }
        }

        else {
            fs.writeFileSync(destination, content);
        }
    }

    if (headersTemplate !== null) {
        const hashes = [...inlineScriptHashes].sort().map(h => `'sha256-${h}'`).join(" ");
        fs.writeFileSync(
            path.join(output, "_headers"),
            headersTemplate.replace(/\{\{\s*CSP_SCRIPT_HASHES\s*\}\}/g, hashes)
        );
    }

    fs.writeFileSync(
        path.join(output, "version.json"),
        JSON.stringify(version, null, 2)
    );

    console.log("");
    console.log("Build concluído!");
    console.log(`Commit: ${commit}`);
    console.log(`Branch: ${branch}`);
    console.log(`Build: ${buildDate}`);
}

build().catch(error => {
    console.error("Build falhou:");
    console.error(error);
    process.exit(1);
});