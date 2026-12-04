import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { Geometry, WKB_NDR, WKB_XDR, initMeos } from '../../core/index.js';

// The constants of the MEOS macros hold the values MEOS reads: a byte order
// written with one is the byte order HexEWKB states in its first byte.
describe('constants of the MEOS macros', () => {
	before(async () => {
		await initMeos();
	});

	it('WKB_XDR writes big-endian HexEWKB', () => {
		const gs = Geometry.fromText('POINT(1 1)', 4326);
		assert.equal(gs.asHexEWKB(WKB_XDR).slice(0, 2), '00');
	});

	it('WKB_NDR writes little-endian HexEWKB', () => {
		const gs = Geometry.fromText('POINT(1 1)', 4326);
		assert.equal(gs.asHexEWKB(WKB_NDR).slice(0, 2), '01');
	});

	it('big-endian HexEWKB reads back as the same geometry', () => {
		const gs = Geometry.fromText('Polygon((1 1,1 2,2 2,2 1,1 1))', 4326);
		assert.ok(gs.same(Geometry.fromHexEWKB(gs.asHexEWKB(WKB_XDR))));
	});
});
