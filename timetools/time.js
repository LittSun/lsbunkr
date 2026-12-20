/* TimeTools — conversões sem DOM (testadas em tests/unit/timetools.test.mjs). */

export const round3 = (n) => Math.round(n * 1000) / 1000;

export function hmsToSeconds(h, m, s) {
	return round3(h * 3600 + m * 60 + s);
}

/* 3725 → "1h 2m 5s"; 0 → "0s". */
export function secondsToHmsLabel(total) {
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = round3(total % 60);
	const parts = [];
	if (h) parts.push(`${h}h`);
	if (m) parts.push(`${m}m`);
	if (s || parts.length === 0) parts.push(`${s}s`);
	return parts.join(' ');
}

/* Segundos (com sinal) → "HH:MM:SS", arredondando ao segundo. */
export function formatHms(totalSecondsSigned) {
	const negative = totalSecondsSigned < 0;
	const abs = Math.round(Math.abs(totalSecondsSigned));
	const h = Math.floor(abs / 3600);
	const m = Math.floor((abs % 3600) / 60);
	const s = abs % 60;
	const pad = (n) => String(n).padStart(2, '0');
	return `${negative ? '-' : ''}${pad(h)}:${pad(m)}:${pad(s)}`;
}
