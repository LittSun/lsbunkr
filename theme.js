const THEME_KEY = 'lsbunkr-theme';
const LIGHT = 'light';
const DARK = 'dark';

function getPreferredTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === LIGHT || stored === DARK) return stored;
  } catch (e) {

  }

  return window.matchMedia('(prefers-color-scheme: light)').matches ? LIGHT : DARK;
}

function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (e) {

  }
}

function applyTheme(theme) {
  const isLight = theme === LIGHT;
  document.documentElement.classList.toggle(LIGHT, isLight);
  saveTheme(isLight ? LIGHT : DARK);

  document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
    btn.textContent = isLight ? 'Modo escuro' : 'Modo claro';
    btn.setAttribute('aria-label', `Ativar modo ${isLight ? 'escuro' : 'claro'}`);
  });
}

function toggleTheme() {
  applyTheme(document.documentElement.classList.contains(LIGHT) ? DARK : LIGHT);
}

function bindThemeToggles() {
  document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
    if (btn.dataset.themeBound === 'true') return;
    btn.dataset.themeBound = 'true';
    btn.addEventListener('click', toggleTheme);
  });
}

window.addEventListener('DOMContentLoaded', () => {
  applyTheme(getPreferredTheme());
  bindThemeToggles();
});

window.addEventListener('site-shell-ready', bindThemeToggles);
