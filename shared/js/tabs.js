/* Abas acessíveis (padrão WAI-ARIA tablist) sobre a marcação existente:
   <ul role="tablist"> com <li role="tab">. Cada página continua decidindo
   como mostrar o painel (onSelect); aqui ficam o teclado e os atributos ARIA. */

export function syncTabs(tablist, activeTab) {
	for (const tab of tablist.querySelectorAll('[role="tab"]')) {
		const on = tab === activeTab;
		tab.setAttribute('aria-selected', String(on));
		tab.tabIndex = on ? 0 : -1;
	}
}

export function initTabs(tablist, onSelect, isActive = (tab) => tab.classList.contains('active')) {
	const tabs = () => [...tablist.querySelectorAll('[role="tab"]')];
	const select = (tab, focus) => {
		onSelect(tab);
		syncTabs(tablist, tab);
		if (focus) tab.focus();
	};

	tablist.addEventListener('click', (e) => {
		const tab = e.target.closest('[role="tab"]');
		if (tab && tablist.contains(tab)) select(tab, false);
	});

	tablist.addEventListener('keydown', (e) => {
		const list = tabs();
		const i = list.indexOf(e.target.closest('[role="tab"]'));
		if (i === -1) return;
		let next = null;
		if (e.key === 'ArrowRight') next = list[(i + 1) % list.length];
		else if (e.key === 'ArrowLeft') next = list[(i - 1 + list.length) % list.length];
		else if (e.key === 'Home') next = list[0];
		else if (e.key === 'End') next = list[list.length - 1];
		else if (e.key === 'Enter' || e.key === ' ') next = list[i];
		if (!next) return;
		e.preventDefault();
		select(next, true);
	});

	syncTabs(tablist, tabs().find(isActive) || tabs()[0]);
}
