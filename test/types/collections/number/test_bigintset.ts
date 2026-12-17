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
import { initMeos } from '../../../../core/runtime/meos.js';
import { BigIntSet } from '../../../../core/objects/objects.generated.js';

before(async () => {
	await initMeos();
});

describe('BigIntSet - Construction', () => {
	it('fromString returns a non-zero pointer', () => {
		const s = BigIntSet.fromText('{1, 3, 7, 15}');
		assert.ok(s.ptr !== 0);
		s.free();
	});

	it('toString round-trips WKT', () => {
		const s = BigIntSet.fromText('{1, 3, 7}');
		assert.equal(s.toString(), '{1, 3, 7}');
		s.free();
	});

	it('fromHexWKB round-trips through asHexWKB', () => {
		const s1 = BigIntSet.fromText('{1, 3, 7}');
		const hex = s1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const s2 = BigIntSet.fromHexWKB(hex);
		assert.equal(s2.toString(), s1.toString());
		s1.free();
		s2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const s1 = BigIntSet.fromText('{1, 3, 7}');
		const wkb = s1.asBinary();
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), s1.asHexWKB());
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		const s2 = BigIntSet.fromBinary(wkb);
		assert.equal(s2.toString(), s1.toString());
		s1.free();
		s2.free();
	});

	it('copy produces a distinct pointer with identical WKT', () => {
		const s = BigIntSet.fromText('{1, 3, 7}');
		const c = s.copy();
		assert.notEqual(s.ptr, c.ptr);
		assert.equal(c.toString(), s.toString());
		s.free();
		c.free();
	});
});

describe('BigIntSet - Accessors', () => {
	it('numValues returns correct count', () => {
		const s = BigIntSet.fromText('{1, 3, 7, 15}');
		assert.equal(s.numValues(), 4);
		s.free();
	});

	it('startValue returns smallest element', () => {
		const s = BigIntSet.fromText('{1, 3, 7, 15}');
		assert.equal(s.startValue(), 1n);
		s.free();
	});

	it('endValue returns largest element', () => {
		const s = BigIntSet.fromText('{1, 3, 7, 15}');
		assert.equal(s.endValue(), 15n);
		s.free();
	});

	it('valueN returns the element at a 1-based index, as MEOS counts', () => {
		const s = BigIntSet.fromText('{1, 3, 7, 15}');
		assert.equal(s.valueN(1), 1n);
		assert.equal(s.valueN(2), 3n);
		assert.equal(s.valueN(3), 7n);
		assert.equal(s.valueN(4), 15n);
		s.free();
	});

	it('hash returns a number', () => {
		const s = BigIntSet.fromText('{1, 3, 7}');
		assert.equal(typeof s.hash(), 'number');
		s.free();
	});
});

describe('BigIntSet - Set predicates', () => {
	it('isContainedIn: {1,3} is contained in {1,3,7}', () => {
		const a = BigIntSet.fromText('{1, 3}');
		const b = BigIntSet.fromText('{1, 3, 7}');
		assert.equal(a.contained(b), true);
		a.free();
		b.free();
	});

	it('contains: {1,3,7} contains {3}', () => {
		const a = BigIntSet.fromText('{1, 3, 7}');
		const b = BigIntSet.fromText('{3}');
		assert.equal(a.contains(b), true);
		a.free();
		b.free();
	});

	it('overlaps: {1,3} and {3,7} overlap', () => {
		const a = BigIntSet.fromText('{1, 3}');
		const b = BigIntSet.fromText('{3, 7}');
		assert.equal(a.overlaps(b), true);
		a.free();
		b.free();
	});

	it('overlaps: {1,3} and {7,15} do not overlap', () => {
		const a = BigIntSet.fromText('{1, 3}');
		const b = BigIntSet.fromText('{7, 15}');
		assert.equal(a.overlaps(b), false);
		a.free();
		b.free();
	});
});

describe('BigIntSet - Distance', () => {
	it('distance is 0 for sets with shared element', () => {
		const a = BigIntSet.fromText('{1, 3, 7}');
		const b = BigIntSet.fromText('{7, 15}');
		assert.equal(a.distance(b), 0n);
		a.free();
		b.free();
	});

	it('distance between disjoint sets', () => {
		const a = BigIntSet.fromText('{1, 3}');
		const b = BigIntSet.fromText('{10, 20}');
		assert.ok(a.distance(b) > 0);
		a.free();
		b.free();
	});
});

describe('BigIntSet - Set operations', () => {
	it('intersection returns shared elements', () => {
		const a = BigIntSet.fromText('{1, 3, 7}');
		const b = BigIntSet.fromText('{3, 7, 15}');
		const r = a.intersection(b);
		assert.ok(r !== null);
		r!.free();
		a.free();
		b.free();
	});

	it('union contains elements from both', () => {
		const a = BigIntSet.fromText('{1, 3}');
		const b = BigIntSet.fromText('{7, 15}');
		const r = a.union(b);
		assert.equal(r!.numValues(), 4);
		r!.free();
		a.free();
		b.free();
	});

	it('minus removes elements present in other', () => {
		const a = BigIntSet.fromText('{1, 3, 7}');
		const b = BigIntSet.fromText('{3}');
		const r = a.minus(b);
		assert.equal(r!.numValues(), 2);
		r!.free();
		a.free();
		b.free();
	});
});

describe('BigIntSet - Comparisons', () => {
	it('eq: same set is equal', () => {
		const a = BigIntSet.fromText('{1, 3, 7}');
		const b = BigIntSet.fromText('{1, 3, 7}');
		assert.equal(a.eq(b), true);
		a.free();
		b.free();
	});

	it('ne: different sets', () => {
		const a = BigIntSet.fromText('{1, 3, 7}');
		const b = BigIntSet.fromText('{1, 3, 8}');
		assert.equal(a.ne(b), true);
		a.free();
		b.free();
	});

	it('lt / gt order', () => {
		const a = BigIntSet.fromText('{1, 3}');
		const b = BigIntSet.fromText('{5, 7}');
		assert.equal(a.lt(b), true);
		assert.equal(b.gt(a), true);
		a.free();
		b.free();
	});
});

describe('BigIntSet - shiftScale', () => {
	it('shift only: all elements shift by 10', () => {
		const s = BigIntSet.fromText('{1, 3, 7}');
		const r = s.shift(10n);
		assert.equal(r.startValue(), 11n);
		assert.equal(r.endValue(), 17n);
		s.free();
		r.free();
	});

	it('scale only: elements are scaled', () => {
		const s = BigIntSet.fromText('{0, 10}');
		const r = s.scale(20n);
		assert.equal(r.startValue(), 0n);
		assert.equal(r.endValue(), 21n); // BigInt spans +1 for half-open: bounding [0,11)→[0,22) → last element 21
		s.free();
		r.free();
	});
});
