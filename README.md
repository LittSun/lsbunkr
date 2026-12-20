# lsbunkr

Site pessoal de [Little Sunshine](https://pt.wikipedia.org/wiki/User:Little_Sunshine), com ferramentas para editores da Wikipédia em português.

[home.lsbunkr.org](https://home.lsbunkr.org)

## Ferramentas

| Ferramenta | Caminho | Descrição |
|---|---|---|
| **Mais+** | `/mais/` | Ferramentas criadas em participação com o Projeto Mais+. |
| **Userboxes** | `/ubx/` | Criador de userboxes, com cores, imagens do Commons e verificação de contraste WCAG. |
| **Ronda** | `/ronda/` | Estatísticas de uso do Ronda (edições e registros com a etiqueta Ronda). |
| **TimeTools** | `/timetools/` | Conversor e calculadora de tempo (HH:MM:SS ↔ segundos). |

Cada ferramenta é uma subpágina estática, em HTML, CSS e JavaScript sem framework.

## Estrutura

```
index.html, 404.html, license.html   páginas da raiz
styles.css, theme.js                 estilo global (tokens, cabeçalho, abas) e tema claro/escuro
shared/                              cabeçalho/rodapé, fontes (fonts.css) e módulos JS comuns
  js/mw-api.js                       cliente da API do MediaWiki (só domínios da Wikimedia)
  js/tabs.js                         abas acessíveis (tablist, teclado)
assets/                              logotipos (WebP) e fontes (woff2)
vendor/                              bibliotecas de terceiros (PapaParse, SheetJS)
<ferramenta>/script.js               entrada da página (ES Module)
<ferramenta>/*.js                    regras sem DOM, cobertas por testes unitários
_headers                             cabeçalhos HTTP do Cloudflare Pages (cache e segurança)
build.js                             build de produção
tests/                               testes unitários, de ponta a ponta e visuais
```

## Desenvolvimento

```bash
npm ci            # instala as dependências exatas do package-lock.json
npm run dev       # serve o código-fonte em http://localhost:8080 (sem build)
npm run preview   # build + serve o dist/ com os cabeçalhos do _headers
```

Os scripts das ferramentas são ES Modules: abra as páginas por um servidor (`npm run dev`), não por `file://`.

## Build

```bash
npm run build
```

Gera `dist/` com minificação, cabeçalho e rodapé embutidos e versionamento via Git: todo `.js`/`.css` local recebe `?v=<commit>`, inclusive os `import` entre módulos. Por isso o `_headers` pode mandar o navegador guardar esses arquivos por um ano. Só vão para `dist/` os arquivos do site (HTML, CSS, JS, JSON, imagens, fontes, `_headers`, `robots.txt`).

No Cloudflare Pages, o comando de build recomendado é `npm ci && npm run build`, com saída em `dist`.

## Testes e qualidade

```bash
npm run lint       # Biome (regras de correção e de código suspeito)
npm test           # testes unitários (node:test)
npm run test:e2e   # Playwright: build + site servido com _headers e CSP valendo, APIs simuladas
```

Os testes de ponta a ponta não acessam a internet: as APIs da Wikimedia, o PagePile e o Commons são simulados. Qualquer erro no console ou violação de CSP faz o teste falhar. O CI (`.github/workflows/ci.yml`) roda os três em cada PR.

Para mudanças visuais, há uma comparação de capturas de tela local:

```bash
npm run test:visual -- --update-snapshots   # antes de mexer no CSS: grava as referências
npm run test:visual                         # depois: compara
```

As referências dependem das fontes do sistema, por isso ficam fora do Git.

## Pendências conhecidas

- **CSP em modo de observação.** O `_headers` envia `Content-Security-Policy-Report-Only`. Depois de uma semana sem violações no console, troque o nome do cabeçalho para `Content-Security-Policy`.
- **SheetJS 0.18.5.** É a última versão no npm e tem dois alertas de segurança (CVE-2023-30533 e CVE-2024-22363), ambos ligados à **leitura** de arquivos; o Mais+ só gera planilhas. As versões corrigidas são distribuídas em `cdn.sheetjs.com`: para atualizar, troque `vendor/xlsx-0.18.5.full.min.js` pelo `xlsx.full.min.js` da versão nova e ajuste o nome no `mais/script.js`.
- **Fuso das datas do Mais+.** Os limites do período são enviados em UTC (comportamento original). Se as regras dos concursos forem no horário de Brasília, ajuste `toISODate` em `mais/contribs.js` (há teste cobrindo).

## Licença

- **Código:** [GPLv3](https://www.gnu.org/licenses/gpl-3.0.pt-br.html)
- **Textos e mídia:** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br)

Exceções: logotipo (fonte BD Renaissance, sem licença clara) e materiais de terceiros podem ter licenças próprias. As fontes Grenze e Bebas Neue (em `assets/fonts/`) são distribuídas sob a SIL Open Font License; PapaParse (MIT) e SheetJS Community Edition (Apache 2.0) estão em `vendor/`.

## Contato

Issues no [GitHub](https://github.com/LittSun/lsbunkr/issues) ou via [User talk:Little Sunshine](https://pt.wikipedia.org/wiki/User_talk:Little_Sunshine).
