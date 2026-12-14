(function () {
  // Abas feitas com <li class="tab-btn"> (Mais+, Userboxes): focáveis e
  // acionáveis pelo teclado (Enter/Espaço), como botões.
  function enhanceTabs() {
    document.querySelectorAll('.tab-btn').forEach((tab) => {
      if (tab.hasAttribute('tabindex')) return;
      tab.setAttribute('tabindex', '0');
      tab.setAttribute('role', 'button');
    });
  }
  document.addEventListener('keydown', (e) => {
    const tab = e.target.closest && e.target.closest('.tab-btn');
    if (!tab || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    tab.click();
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enhanceTabs, { once: true });
  else enhanceTabs();

  const headerTarget = document.getElementById('site-header');
  const footerTarget = document.getElementById('site-footer');

  if (!headerTarget && !footerTarget) return;

  // O build.js já embute cabeçalho e rodapé no HTML (necessário para as
  // transições entre páginas capturarem a página completa no primeiro quadro).
  // Sem build (desenvolvimento local), eles são buscados aqui, como antes.
  const needsHeader = headerTarget && !headerTarget.childElementCount;
  const needsFooter = footerTarget && !footerTarget.childElementCount;

  const fallbackConfig = {
    title: document.title || 'lsbunkr',
    subtitle: document.querySelector('meta[name="description"]')?.content || 'página pessoal · experimentos · ferramentas'
  };

  function getPageConfig() {
    const normalizedPath = window.location.pathname.replace(/index\.html$/, '').replace(/\/$/, '') || '/';

    return fetch(new URL('/shared/pages.json', window.location.origin))
      .then((response) => response.json())
      .then((pages) => pages[normalizedPath] || pages[window.location.pathname] || fallbackConfig)
      .catch(() => fallbackConfig);
  }

  function renderSharedContent() {
    const headerPromise = needsHeader
      ? Promise.all([
          getPageConfig(),
          fetch(new URL('/shared/header.html', window.location.origin)).then((response) => response.text())
        ]).then(([config, html]) => {
          headerTarget.innerHTML = html
            .replace(/\{\{pageTitle\}\}/g, config.title)
            .replace(/\{\{pageSubtitle\}\}/g, config.subtitle);
          const section = '/' + (window.location.pathname.split('/')[1] || '').replace(/\.html$/, '');
          headerTarget.querySelectorAll('.site-shell-nav a').forEach((a) => {
            if (a.getAttribute('href') === (section === '/' ? '/' : section + '/')) a.setAttribute('aria-current', 'page');
          });
        })
      : Promise.resolve();

    const footerPromise = needsFooter
      ? fetch(new URL('/shared/footer.html', window.location.origin))
          .then((response) => response.text())
          .then((html) => {
            footerTarget.innerHTML = html;
          })
      : Promise.resolve();

    Promise.all([headerPromise, footerPromise]).then(() => {
      window.dispatchEvent(new Event('site-shell-ready'));
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderSharedContent, { once: true });
  } else {
    renderSharedContent();
  }
})();
