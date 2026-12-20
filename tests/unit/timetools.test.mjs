import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatHms, hmsToSeconds, secondsToHmsLabel } from '../../timetools/time.js';

test('hmsToSeconds', () => {
	assert.equal(hmsToSeconds(1, 2, 5), 3725);
	assert.equal(hmsToSeconds(0, 0, 1.2345), 1.235);
});

test('secondsToHmsLabel', () => {
	assert.equal(secondsToHmsLabel(3725), '1h 2m 5s');
	assert.equal(secondsToHmsLabel(3600), '1h');
	assert.equal(secondsToHmsLabel(0), '0s');
});

test('formatHms', () => {
	assert.equal(formatHms(3725), '01:02:05');
	assert.equal(formatHms(-61), '-00:01:01');
	assert.equal(formatHms(59.6), '00:01:00');
});
