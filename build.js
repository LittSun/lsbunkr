const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const source = ".";
const output = "dist";

const ignoredDirectories = [
    "node_modules",
    ".git",
    "dist"
];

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

    const files = walk(source);

    for (const file of files) {
        const relativePath = path.relative(source, file);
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

            content = content
                .replace(/\{\{\s*BUILD_VERSION_LINK\s*\}\}/g, versionLink)
                .replace(/\{\{\s*BUILD_VERSION\s*\}\}/g, versionLabel)
                .replace(/\{\{\s*BUILD_COMMIT\s*\}\}/g, commit)
                .replace(/\{\{\s*BUILD_DATE\s*\}\}/g, new Date(buildDate).toLocaleDateString("pt-BR"));

            const { minify: minifyHTML } =
                require("html-minifier-terser");

            const minified = await minifyHTML(content, {
                collapseWhitespace: true,
                removeComments: true,
                removeRedundantAttributes: true,
                removeScriptTypeAttributes: true,
                removeStyleLinkTypeAttributes: true,
                useShortDoctype: true,
                minifyCSS: true,
                minifyJS: true
            });

            fs.writeFileSync(destination, minified);
        }

        else if (extension === ".css") {
            const CleanCSS = require("clean-css");

            const minified = new CleanCSS({
                level: 2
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

        else if (extension === ".js") {
            const { minify: minifyJS } =
                require("terser");

            const result = await minifyJS(content, {
                compress: true,
                mangle: true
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