// Testes de ponta a ponta contra o site gerado (dist/), servido com os
// cabeçalhos do _headers e a CSP valendo (CSP_ENFORCE=1).
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const executablePath = process.env.CHROME_PATH || undefined;

export default defineConfig({
	testDir: 'tests',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['github'], ['list']] : 'list',
	use: {
		baseURL: `http://localhost:${PORT}`,
		locale: 'pt-BR',
		timezoneId: 'America/Sao_Paulo',
		trace: 'retain-on-failure',
		launchOptions: { executablePath },
	},
	projects: [
		{ name: 'e2e', testDir: 'tests/e2e', use: { ...devices['Desktop Chrome'], launchOptions: { executablePath } } },
		{
			// Comparação visual: as imagens de referência dependem das fontes do sistema,
			// por isso não vão para o repositório. Gere com --update-snapshots antes de mexer
			// no CSS e compare depois (npm run test:visual).
			name: 'visual',
			testDir: 'tests/visual',
			use: { ...devices['Desktop Chrome'], launchOptions: { executablePath } },
		},
	],
	webServer: {
		command: `npm run build && node scripts/serve.mjs dist ${PORT}`,
		url: `http://localhost:${PORT}/`,
		env: { CSP_ENFORCE: '1' },
		reuseExistingServer: !process.env.CI,
		timeout: 120_000,
	},
});
