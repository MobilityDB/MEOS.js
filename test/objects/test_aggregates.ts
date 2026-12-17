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
import { initMeos } from '../../core/runtime/meos.js';
import { Raster, TBool, TBox, TFloat, TsTzSpan } from '../../core/objects/objects.generated.js';

// An aggregate of the catalog's `aggregates`, read by the object layer
// (codegen/ObjectGenerator.ts) as a static method of the class of its values:
// the transition threaded over the values from a NULL state, then the final
// function. Each answer is the one MobilityDB's 500_raster test states for the
// same tiles.

before(async () => {
	await initMeos();
});

// The example of the manual: two 2x2 tiles of one 32BF band, the second one
// pixel east and one south of the first, holding 1 and 3.
const tiles = () => [
	Raster.makeEmpty(2, 2, 0, 2, 1, -1, 0, 0, 3857)!.addBand(1, '32BF', 1, -9999, true)!,
	Raster.makeEmpty(2, 2, 1, 1, 1, -1, 0, 0, 3857)!.addBand(1, '32BF', 3, -9999, true)!,
];

describe('generated object layer: an aggregate over the values of a class', () => {
	it('unions the tiles, the mean where they overlap', () => {
		const rs = tiles();
		using union = Raster.rasterUnion(rs, 1, 'MEAN')!;
		// {{1,1,NULL},{1,2,3},{NULL,3,3}}
		const [values, nodata] = union.dumpValues(1, true);
		assert.deepEqual(nodata, [false, false, true, false, false, false, true, false, false]);
		assert.deepEqual(values.filter((_v, i) => !nodata[i]), [1, 1, 1, 2, 3, 3, 3]);
		rs.forEach(r => r[Symbol.dispose]());
	});

	it('states the statistics of a band over the tiles', () => {
		const rs = tiles();
		using stats = Raster.summaryStatsAgg(rs, 1, true)!;
		assert.equal(stats.count(), 8n);
		assert.equal(stats.sum(), 16);
		assert.equal(stats.mean(), 2);
		assert.equal(stats.stddev(), 1);
		assert.equal(stats.min(), 1);
		assert.equal(stats.max(), 3);
		rs.forEach(r => r[Symbol.dispose]());
	});

	it('answers NULL over no values', () => {
		assert.equal(Raster.rasterUnion([], 1, 'MEAN'), null);
		assert.equal(Raster.summaryStatsAgg([], 1, true), null);
		assert.equal(TFloat.extent([]), null);
		assert.equal(TBool.extent([]), null);
	});
});

// An aggregate the catalog states without a final function answers its state,
// as 'states the statistics of a band over the tiles' answers its final
// function's result; each answer the one PyMEOS's
// tests/aggregators/aggregators_test.py states for the same values.
describe('generated object layer: an aggregate without a final function', () => {
	it('answers the box of temporal numbers as their extent', () => {
		const floats = [TFloat.fromText('[1@2000-01-01, 3@2000-01-03]')!, TFloat.fromText('[2@2000-01-02, 2@2000-01-04]')!];
		using extent = TFloat.extent(floats as TFloat[])!;
		using expected = TBox.fromText('TBOXFLOAT XT([1, 3],[2000-01-01, 2000-01-04])')!;
		assert.equal(extent.toString(), expected.toString());
		floats.forEach(f => f[Symbol.dispose]());
	});

	it('answers the period of temporal booleans as their extent', () => {
		const bools = [TBool.fromText('[t@2000-01-01, f@2000-01-03]')!, TBool.fromText('[t@2000-01-02, t@2000-01-04]')!];
		using extent = TBool.extent(bools as TBool[])!;
		using expected = TsTzSpan.fromText('[2000-01-01, 2000-01-04]')!;
		assert.equal(extent.toString(), expected.toString());
		bools.forEach(b => b[Symbol.dispose]());
	});
});
