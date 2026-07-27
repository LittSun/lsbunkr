# lsbunkr

Site pessoal de [Little Sunshine](https://pt.wikipedia.org/wiki/User:Little_Sunshine), com ferramentas para editores da Wikipédia em português.

🔗 [home.lsbunkr.org](https://home.lsbunkr.org) · 📦 [github.com/LittSun/lsbunkr](https://github.com/LittSun/lsbunkr)

## Ferramentas

| Ferramenta | Caminho | Descrição |
|---|---|---|
| **Mais+** | `/mais/` | Consulta contribuições no Wikidata por período, com destaque de QIDs/propriedades e exportação `.xlsx`. |
| **Userboxes** | `/ubx/` | Criador de userboxes, com cores, imagens do Commons e verificação de contraste WCAG. |
| **TimeTools** | `/timetools/` | Conversor e calculadora de tempo (HH:MM:SS ↔ segundos). |

Cada ferramenta é uma subpágina estática, compartilhando estilo e JS via `shared/`.

## Build

```bash
npm install
npm run build
```

Gera os arquivos de produção em `dist/`, com minificação e versionamento automático via Git.

## Licença

- **Código:** [GPLv3](https://www.gnu.org/licenses/gpl-3.0.pt-br.html)
- **Textos e mídia:** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br)

Exceções: logotipo (fonte BD Renaissance, sem licença clara) e materiais de terceiros podem ter licenças próprias.

## Contato

Issues no [GitHub](https://github.com/LittSun/lsbunkr/issues) ou via [User:Little Sunshine](https://pt.wikipedia.org/wiki/User talk:Little_Sunshine).