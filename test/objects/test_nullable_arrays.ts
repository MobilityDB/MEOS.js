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
import { Geo, Raster, TPoint } from '../../core/objects/objects.generated.js';

// An array MEOS takes as NULL (its @nullable, the shape's `nullable`) is a
// method's argument that can be null, which crosses as a null pointer and no
// elements, as a value does in test_nullable_arguments.ts. The other arrays of
// its count are read in step still, so one given has their length.

before(async () => {
	await initMeos();
});

const sequence = (z: number[] | null) =>
	TPoint.makeCoords([1, 2], [3, 5], z, [0n, 1000000n], 0, false, true, true, 'linear', true);

const grid = () => {
	using empty = Raster.makeEmpty(3, 2, 0, 2, 1, -1, 0, 0, 0)!;
	using one = empty.addBand(1, '64BF', 7, -1, true)!;
	return one.addBand(2, '64BF', 8, -1, true)!;
};

describe('generated object layer: an array MEOS takes as NULL', () => {
	it('makes a sequence of points without its third coordinate', () => {
		using seq = sequence(null);
		assert.equal(seq.toString(), '[POINT(1 3)@2000-01-01 00:00:00+00, POINT(2 5)@2000-01-01 00:00:01+00]');
	});

	it('makes a sequence of points with its third coordinate', () => {
		using seq = sequence([7, 8]);
		assert.equal(seq.toString(), '[POINT Z (1 3 7)@2000-01-01 00:00:00+00, POINT Z (2 5 8)@2000-01-01 00:00:01+00]');
	});

	it('refuses a third coordinate of another length', () => {
		assert.throws(() => sequence([7]), RangeError);
	});

	it('clips every band without a list of bands', () => {
		using r = grid();
		using cell = Geo.fromText('POLYGON((0 0,2 0,2 2,0 2,0 0))', 0);
		using all = r.clip(null, cell, null, true, false)!;
		using second = r.clip([2], cell, null, true, false)!;
		assert.equal(all.numBands(), 2);
		assert.equal(second.numBands(), 1);
	});

	it('counts every value without a list of values', () => {
		using r = grid();
		assert.deepEqual(r.valueCount(1, true, null, 0), [{ value: 7, count: 6 }]);
		assert.deepEqual(r.valueCount(1, true, [9], 0), [{ value: 9, count: 0 }]);
	});

	it('writes a raster without options', () => {
		using r = grid();
		const plain = r.asGdal('GTiff', null, 0);
		const packed = r.asGdal('GTiff', ['COMPRESS=DEFLATE'], 0);
		assert.equal(plain[0], 'I'.charCodeAt(0));
		assert.notEqual(plain.length, packed.length);
	});
});
