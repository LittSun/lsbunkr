(function () {
  const headerTarget = document.getElementById('site-header');
  const footerTarget = document.getElementById('site-footer');

  if (!headerTarget && !footerTarget) return;

  const pageConfig = {
    '/': { title: 'lsbunkr', subtitle: 'página pessoal · experimentos · ferramentas' },
    '/timeconvert': { title: 'TimeTools', subtitle: 'conversor e calculadora de tempo' },
    '/ubx': { title: 'Userboxes', subtitle: 'criador de userboxes · pt' },
    '/ronda': { title: 'Ronda', subtitle: 'estatísticas de uso · pt' },
    '/404.html': { title: '404', subtitle: 'página não encontrada' }
  };

  const normalizedPath = window.location.pathname.replace(/index\.html$/, '').replace(/\/$/, '');
  const currentConfig = pageConfig[normalizedPath] || pageConfig[window.location.pathname] || {
    title: document.title || 'lsbunkr',
    subtitle: document.querySelector('meta[name="description"]')?.content || 'página pessoal · experimentos · ferramentas'
  };

  function renderSharedContent() {
    const headerUrl = new URL('/shared/header.html', window.location.origin);
    const footerUrl = new URL('/shared/footer.html', window.location.origin);

    const headerPromise = fetch(headerUrl)
      .then((response) => response.text())
      .then((html) => {
        if (headerTarget) {
          headerTarget.innerHTML = html
            .replace(/\{\{pageTitle\}\}/g, currentConfig.title)
            .replace(/\{\{pageSubtitle\}\}/g, currentConfig.subtitle);
        }
      });

    const footerPromise = fetch(footerUrl)
      .then((response) => response.text())
      .then((html) => {
        if (footerTarget) {
          footerTarget.innerHTML = html;
        }
      });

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
