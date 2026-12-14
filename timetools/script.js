const modeButtons = document.querySelectorAll('.toggle-btn');
const panels = {
  hms2s: document.getElementById('panel-hms2s'),
  s2hms: document.getElementById('panel-s2hms'),
  calc: document.getElementById('panel-calc'),
};
const inputs = {
  h: document.getElementById('h'),
  m: document.getElementById('m'),
  s: document.getElementById('s'),
  sec: document.getElementById('sec-in'),
};
const resultHms = document.getElementById('result-hms2s');
const resultS = document.getElementById('result-s2hms');
const resultCalc = document.getElementById('result-calc');
const calcRowsEl = document.getElementById('calc-rows');
const calcAddRowBtn = document.getElementById('calc-add-row');
const historyWrap = document.getElementById('history-wrap');
const historyList = document.getElementById('history-list');
const history = [];
let mode = 'hms2s';
let lastKey = '';
const MAX_CALC_ROWS = 8;
const MODE_KEY = 'timetools-modo';
const HISTORY_DELAY = 1200; // ms parado antes de ir para o histórico
let historyTimer = null;
const round3 = n => Math.round(n * 1000) / 1000;

function updateMode(button) {
  modeButtons.forEach(btn => btn.classList.toggle('active', btn === button));
  mode = button.dataset.mode;
  try { localStorage.setItem(MODE_KEY, mode); } catch (e) {}
  panels.hms2s.style.display = mode === 'hms2s' ? 'block' : 'none';
  panels.s2hms.style.display = mode === 's2hms' ? 'block' : 'none';
  panels.calc.style.display = mode === 'calc' ? 'block' : 'none';
}

function calcHms2s() {
  const h = parseFloat(inputs.h.value) || 0;
  const m = parseFloat(inputs.m.value) || 0;
  const s = parseFloat(inputs.s.value) || 0;

  if (h === 0 && m === 0 && s === 0) {
    setResult(resultHms, null);
    return;
  }

  const total = round3(h * 3600 + m * 60 + s);
  setResult(resultHms, total, 'segundos');
  const label = [h ? `${h}h` : '', m ? `${m}m` : '', s ? `${s}s` : '']
    .filter(Boolean)
    .join(' ');
  addHistory(`${label}`, `${total} s`, () => fillHms(h, m, s));
}

function fillHms(h, m, s) {
  inputs.h.value = h || '';
  inputs.m.value = m || '';
  inputs.s.value = s || '';
  calcHms2s();
}

function calcS2hms() {
  const total = parseFloat(inputs.sec.value);
  if (isNaN(total) || total < 0) {
    setResult(resultS, null);
    return;
  }

  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = round3(total % 60);
  const parts = [];
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  if (s || parts.length === 0) parts.push(`${s}s`);
  const display = parts.join(' ');
  setResult(resultS, display);
  addHistory(`${total} s`, display, () => {
    inputs.sec.value = total;
    calcS2hms();
  });
}

function formatHms(totalSecondsSigned) {
  const negative = totalSecondsSigned < 0;
  const abs = Math.round(Math.abs(totalSecondsSigned));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  const pad = n => String(n).padStart(2, '0');
  return `${negative ? '-' : ''}${pad(h)}:${pad(m)}:${pad(s)}`;
}

function createCalcRow(isFirst) {
  const row = document.createElement('div');
  row.className = 'calc-row';
  row.innerHTML = `
    ${isFirst
      ? '<span class="calc-op-label">Base</span>'
      : '<button type="button" class="calc-sign-btn" data-sign="+">+</button>'}
    <input class="field-input calc-input" data-unit="h" type="number" min="0" placeholder="0" />
    <span class="calc-sep">:</span>
    <input class="field-input calc-input" data-unit="m" type="number" min="0" max="59" placeholder="0" />
    <span class="calc-sep">:</span>
    <input class="field-input calc-input" data-unit="s" type="number" min="0" max="59" placeholder="0" />
    ${isFirst
      ? '<span class="calc-remove-spacer"></span>'
      : '<button type="button" class="calc-remove-btn" title="Remover linha">×</button>'}
  `;

  row.querySelectorAll('.calc-input').forEach(el => el.addEventListener('input', calcTimeMath));

  const signBtn = row.querySelector('.calc-sign-btn');
  if (signBtn) {
    signBtn.addEventListener('click', () => {
      const next = signBtn.dataset.sign === '+' ? '-' : '+';
      signBtn.dataset.sign = next;
      signBtn.textContent = next;
      calcTimeMath();
    });
  }

  const removeBtn = row.querySelector('.calc-remove-btn');
  if (removeBtn) {
    removeBtn.addEventListener('click', () => {
      row.remove();
      updateCalcAddButton();
      calcTimeMath();
    });
  }

  return row;
}

function addCalcRow() {
  if (calcRowsEl.children.length >= MAX_CALC_ROWS) return;
  calcRowsEl.appendChild(createCalcRow(false));
  updateCalcAddButton();
}

function updateCalcAddButton() {
  calcAddRowBtn.style.display = calcRowsEl.children.length >= MAX_CALC_ROWS ? 'none' : '';
}

function initCalcRows() {
  calcRowsEl.innerHTML = '';
  calcRowsEl.appendChild(createCalcRow(true));
  calcRowsEl.appendChild(createCalcRow(false));
  updateCalcAddButton();
}

function calcTimeMath() {
  const rows = Array.from(calcRowsEl.querySelectorAll('.calc-row'));
  let totalSeconds = 0;
  let hasValue = false;
  const parts = [];
  const snapshot = [];

  rows.forEach((row, idx) => {
    const h = parseFloat(row.querySelector('[data-unit="h"]').value) || 0;
    const m = parseFloat(row.querySelector('[data-unit="m"]').value) || 0;
    const s = parseFloat(row.querySelector('[data-unit="s"]').value) || 0;
    if (h || m || s) hasValue = true;

    const rowSeconds = h * 3600 + m * 60 + s;
    const signBtn = row.querySelector('.calc-sign-btn');
    const sign = idx === 0 ? 1 : (signBtn && signBtn.dataset.sign === '-' ? -1 : 1);
    totalSeconds += sign * rowSeconds;

    snapshot.push({ h, m, s, sign });
    const rowLabel = formatHms(rowSeconds);
    parts.push(idx === 0 ? rowLabel : `${sign === -1 ? '-' : '+'} ${rowLabel}`);
  });

  if (!hasValue) {
    setResult(resultCalc, null);
    return;
  }

  const display = formatHms(totalSeconds);
  setResult(resultCalc, display, `${Math.round(totalSeconds)} s total`);
  addHistory(parts.join(' '), display, () => restoreCalcSnapshot(snapshot));
}

function restoreCalcSnapshot(snapshot) {
  const calcModeBtn = document.querySelector('[data-mode="calc"]');
  if (mode !== 'calc') updateMode(calcModeBtn);
  calcRowsEl.innerHTML = '';
  snapshot.forEach((entry, idx) => {
    const row = createCalcRow(idx === 0);
    row.querySelector('[data-unit="h"]').value = entry.h || '';
    row.querySelector('[data-unit="m"]').value = entry.m || '';
    row.querySelector('[data-unit="s"]').value = entry.s || '';
    const signBtn = row.querySelector('.calc-sign-btn');
    if (signBtn && entry.sign === -1) {
      signBtn.dataset.sign = '-';
      signBtn.textContent = '-';
    }
    calcRowsEl.appendChild(row);
  });
  updateCalcAddButton();
  calcTimeMath();
}

function setResult(box, value, unit) {
  const vEl = box.querySelector('.result-value');
  let uEl = box.querySelector('.result-unit');
  if (value === null || value === undefined) {
    clearTimeout(historyTimer); // campo esvaziado: descarta o que ia para o histórico
    vEl.textContent = '—';
    if (uEl) uEl.textContent = '';
    box.classList.add('empty');
  } else {
    vEl.textContent = value;
    if (unit) {
      if (!uEl) {
        uEl = document.createElement('span');
        uEl.className = 'result-unit';
        box.appendChild(uEl);
      }
      uEl.textContent = unit;
    }
    box.classList.remove('empty');
  }
}

function copyText(text, btn) {
  const done = label => {
    btn.textContent = label;
    btn.classList.add('copied');
    setTimeout(() => {
      btn.textContent = 'Copiar';
      btn.classList.remove('copied');
    }, 1500);
  };
  navigator.clipboard.writeText(text).then(() => done('Copiado!'), () => done('Não copiou'));
}

/* O histórico só recebe o valor depois que a pessoa para de digitar;
   antes, cada tecla ("1", "12", "123"…) virava uma entrada. */
function addHistory(from, to, clickFn) {
  clearTimeout(historyTimer);
  historyTimer = setTimeout(() => {
    const key = `${from}→${to}`;
    if (key === lastKey) return;
    lastKey = key;
    history.unshift({ from, to, clickFn });
    if (history.length > 6) history.pop();
    renderHistory();
  }, HISTORY_DELAY);
}

function renderHistory() {
  historyWrap.style.display = history.length ? '' : 'none';
  historyList.innerHTML = '';
  history.forEach(({ from, to, clickFn }) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'history-item';
    item.title = 'Usar de novo';
    item.innerHTML = `
      <span class="hi-from">${from}</span>
      <span class="hi-arrow">→</span>
      <span class="hi-to">${to}</span>
    `;
    item.addEventListener('click', clickFn);
    historyList.appendChild(item);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  modeButtons.forEach(btn => {
    btn.addEventListener('click', () => updateMode(btn));
  });

  [inputs.h, inputs.m, inputs.s].forEach(el => el.addEventListener('input', calcHms2s));
  inputs.sec.addEventListener('input', calcS2hms);
  document.getElementById('clear-hms2s').addEventListener('click', () => {
    inputs.h.value = inputs.m.value = inputs.s.value = '';
    setResult(resultHms, null);
  });
  document.getElementById('clear-s2hms').addEventListener('click', () => {
    inputs.sec.value = '';
    setResult(resultS, null);
  });
  document.getElementById('copy-hms2s').addEventListener('click', () => {
    const val = resultHms.querySelector('.result-value').textContent;
    if (val === '—') return;
    copyText(val, document.getElementById('copy-hms2s'));
  });
  document.getElementById('copy-s2hms').addEventListener('click', () => {
    const val = resultS.querySelector('.result-value').textContent;
    if (val === '—') return;
    copyText(val, document.getElementById('copy-s2hms'));
  });

  initCalcRows();
  calcAddRowBtn.addEventListener('click', () => {
    addCalcRow();
    calcTimeMath();
  });
  document.getElementById('clear-calc').addEventListener('click', () => {
    initCalcRows();
    setResult(resultCalc, null);
  });
  document.getElementById('copy-calc').addEventListener('click', () => {
    const val = resultCalc.querySelector('.result-value').textContent;
    if (val === '—') return;
    copyText(val, document.getElementById('copy-calc'));
  });

  let saved = null;
  try { saved = localStorage.getItem(MODE_KEY); } catch (e) {}
  updateMode(document.querySelector(`.toggle-btn[data-mode="${saved}"]`) || document.querySelector('.toggle-btn.active'));
});