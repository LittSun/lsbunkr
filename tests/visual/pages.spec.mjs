// Regressão visual local: npm run test:visual -- --update-snapshots (antes da mudança),
// depois npm run test:visual (compara). As imagens não vão para o Git.
import { expect, test } from '@playwright/test';

const PAGES = ['/', '/timetools/', '/ubx/', '/mais/', '/license.html', '/nao-existe'];

for (const theme of ['dark', 'light']) {
	for (const width of [375, 1280]) {
		for (const url of PAGES) {
			test(`${theme} ${width} ${url}`, async ({ page }) => {
				await page.setViewportSize({ width, height: 900 });
				await page.addInitScript((t) => localStorage.setItem('lsbunkr-theme', t), theme);
				await page.route((u) => u.hostname !== 'localhost', (r) => r.abort());
				await page.goto(url);
				await page.addStyleTag({ content: '.cloud{display:none!important}.site-shell-footer span:last-child{visibility:hidden}' });
				await expect(page).toHaveScreenshot({ fullPage: true, animations: 'disabled', maxDiffPixelRatio: 0.001 });
			});
		}
	}
}
