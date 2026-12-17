/*****************************************************************************
 *
 * This MobilityDB code is provided under The PostgreSQL License.
 * Copyright (c) 2020-2026, Université libre de Bruxelles and MobilityDB
 * contributors
 *
 * Permission to use, copy, modify, and distribute this software and its
 * documentation for any purpose, without fee, and without a written
 * agreement is hereby granted, provided that the above copyright notice and
 * this paragraph and the following two paragraphs appear in all copies.
 *
 * IN NO EVENT SHALL UNIVERSITE LIBRE DE BRUXELLES BE LIABLE TO ANY PARTY FOR
 * DIRECT, INDIRECT, SPECIAL, INCIDENTAL, OR CONSEQUENTIAL DAMAGES, INCLUDING
 * LOST PROFITS, ARISING OUT OF THE USE OF THIS SOFTWARE AND ITS DOCUMENTATION,
 * EVEN IF UNIVERSITE LIBRE DE BRUXELLES HAS BEEN ADVISED OF THE POSSIBILITY
 * OF SUCH DAMAGE.
 *
 * UNIVERSITE LIBRE DE BRUXELLES SPECIFICALLY DISCLAIMS ANY WARRANTIES,
 * INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY
 * AND FITNESS FOR A PARTICULAR PURPOSE. THE SOFTWARE PROVIDED HEREUNDER IS ON
 * AN "AS IS" BASIS, AND UNIVERSITE LIBRE DE BRUXELLES HAS NO OBLIGATIONS TO
 * PROVIDE MAINTENANCE, SUPPORT, UPDATES, ENHANCEMENTS, OR MODIFICATIONS.
 *
 *****************************************************************************/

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
