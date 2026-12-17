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
import { DateSet } from '../../../../core/objects/objects.generated.js';

before(async () => {
	await initMeos();
});

const D_A = '2000-01-01';
const D_B = '2000-01-11';
const D_C = '2000-01-21';
const D_D = '2000-01-31';

// -------------------------------------------------------------------------
// CONSTRUCTION & OUTPUT
// -------------------------------------------------------------------------

describe('DateSet - Construction', () => {
	it('fromString returns a non-zero pointer', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		assert.ok(s.ptr !== 0);
		s.free();
	});

	it('toString round-trips WKT', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}}`);
		const out = s.toString();
		assert.ok(out.includes('2000-01-01'));
		assert.ok(out.includes('2000-01-11'));
		s.free();
	});

	it('fromHexWKB round-trips through asHexWKB', () => {
		const s1 = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		const hex = s1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const s2 = DateSet.fromHexWKB(hex);
		assert.equal(s2.toString(), s1.toString());
		s1.free();
		s2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const s1 = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		const wkb = s1.asBinary();
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), s1.asHexWKB());
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		const s2 = DateSet.fromBinary(wkb);
		assert.equal(s2.toString(), s1.toString());
		s1.free();
		s2.free();
	});

	it('copy produces a distinct pointer with same content', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}}`);
		const c = s.copy();
		assert.notEqual(s.ptr, c.ptr);
		assert.equal(c.toString(), s.toString());
		s.free();
		c.free();
	});
});

// -------------------------------------------------------------------------
// ACCESSORS
// -------------------------------------------------------------------------

describe('DateSet - Accessors', () => {
	it('numValues returns correct count', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		assert.equal(s.numValues(), 3);
		s.free();
	});

	it('startValue equals first date (day 0)', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		assert.equal(s.startValue(), 0);
		s.free();
	});

	it('endValue equals last date (day 20)', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		assert.equal(s.endValue(), 20);
		s.free();
	});

	it('valueN(0) equals startValue', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		assert.equal(s.valueN(1), s.startValue());
		s.free();
	});

	it('valueN(n-1) equals endValue', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		assert.equal(s.valueN(3), s.endValue());
		s.free();
	});

	it('hash returns a number', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}}`);
		assert.equal(typeof s.hash(), 'number');
		s.free();
	});
});

// -------------------------------------------------------------------------
// CONVERSIONS & MATH
// -------------------------------------------------------------------------

describe('DateSet - Conversions', () => {
	it('toSpan returns a non-zero pointer', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		assert.ok(s.toSpan() !== null);
		s.free();
	});

	it('toSpanSet returns a non-zero pointer', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		assert.ok(s.toSpanset() !== null);
		s.free();
	});

	it('toTsTzSet returns a non-zero pointer', () => {
		const s = DateSet.fromText(`{${D_A}, ${D_B}}`);
		assert.ok(s.toTstzset() !== null);
		s.free();
	});
});

// -------------------------------------------------------------------------
// TOPOLOGICAL PREDICATES
// -------------------------------------------------------------------------

describe('DateSet - Topological predicates', () => {
	it('isContainedIn: {D_A,D_B} is contained in {D_A,D_B,D_C}', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}}`);
		const b = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		assert.equal(a.contained(b), true);
		a.free();
		b.free();
	});

	it('contains: {D_A,D_B,D_C} contains {D_A,D_B}', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		const b = DateSet.fromText(`{${D_A}, ${D_B}}`);
		assert.equal(a.contains(b), true);
		a.free();
		b.free();
	});

	it('overlaps: {D_A,D_B} and {D_B,D_C} share D_B', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}}`);
		const b = DateSet.fromText(`{${D_B}, ${D_C}}`);
		assert.equal(a.overlaps(b), true);
		a.free();
		b.free();
	});

	it('overlaps: {D_A} and {D_C} do not overlap', () => {
		const a = DateSet.fromText(`{${D_A}}`);
		const b = DateSet.fromText(`{${D_C}}`);
		assert.equal(a.overlaps(b), false);
		a.free();
		b.free();
	});
});

// -------------------------------------------------------------------------
// POSITION PREDICATES
// -------------------------------------------------------------------------

describe('DateSet - Position predicates', () => {
	it('isBefore: {D_A,D_B} is before {D_C,D_D}', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}}`);
		const b = DateSet.fromText(`{${D_C}, ${D_D}}`);
		assert.equal(a.left(b), true);
		a.free();
		b.free();
	});

	it('isAfter: {D_C,D_D} is after {D_A,D_B}', () => {
		const a = DateSet.fromText(`{${D_C}, ${D_D}}`);
		const b = DateSet.fromText(`{${D_A}, ${D_B}}`);
		assert.equal(a.right(b), true);
		a.free();
		b.free();
	});

	it('isOverOrBefore: max({D_A,D_C}) <= max({D_B,D_D})', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_C}}`);
		const b = DateSet.fromText(`{${D_B}, ${D_D}}`);
		assert.equal(a.overleft(b), true);
		a.free();
		b.free();
	});

	it('isOverOrAfter: min({D_C,D_D}) >= min({D_A,D_B})', () => {
		const a = DateSet.fromText(`{${D_C}, ${D_D}}`);
		const b = DateSet.fromText(`{${D_A}, ${D_B}}`);
		assert.equal(a.overright(b), true);
		a.free();
		b.free();
	});
});

// -------------------------------------------------------------------------
// DISTANCE
// -------------------------------------------------------------------------

describe('DateSet - Distance', () => {
	it('distance is 0 for sets sharing a date', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}}`);
		const b = DateSet.fromText(`{${D_B}, ${D_C}}`);
		assert.equal(a.distance(b), 0);
		a.free();
		b.free();
	});

	it('distance > 0 for disjoint sets', () => {
		const a = DateSet.fromText(`{${D_A}}`);
		const b = DateSet.fromText(`{${D_C}}`);
		assert.ok(a.distance(b) > 0);
		a.free();
		b.free();
	});
});

// -------------------------------------------------------------------------
// SET OPERATIONS
// -------------------------------------------------------------------------

describe('DateSet - Set operations', () => {
	it('union produces a set containing all dates', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}}`);
		const b = DateSet.fromText(`{${D_C}, ${D_D}}`);
		const u = a.union(b);
		assert.equal(u!.numValues(), 4);
		a.free();
		b.free();
		u!.free();
	});

	it('intersection returns shared dates', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		const b = DateSet.fromText(`{${D_B}, ${D_C}, ${D_D}}`);
		const r = a.intersection(b);
		assert.ok(r !== null);
		assert.equal(r!.numValues(), 2);
		a.free();
		b.free();
		r!.free();
	});

	it('intersection returns null for disjoint sets', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}}`);
		const b = DateSet.fromText(`{${D_C}, ${D_D}}`);
		assert.equal(a.intersection(b), null);
		a.free();
		b.free();
	});

	it('minus removes dates present in other', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}, ${D_C}}`);
		const b = DateSet.fromText(`{${D_B}}`);
		const r = a.minus(b);
		assert.ok(r !== null);
		assert.equal(r!.numValues(), 2);
		a.free();
		b.free();
		r!.free();
	});
});

// -------------------------------------------------------------------------
// COMPARISONS
// -------------------------------------------------------------------------

describe('DateSet - Comparisons', () => {
	it('eq: same set', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}}`);
		const b = DateSet.fromText(`{${D_A}, ${D_B}}`);
		assert.equal(a.eq(b), true);
		a.free();
		b.free();
	});

	it('ne: different sets', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}}`);
		const b = DateSet.fromText(`{${D_A}, ${D_C}}`);
		assert.equal(a.ne(b), true);
		a.free();
		b.free();
	});

	it('lt / gt order', () => {
		const a = DateSet.fromText(`{${D_A}}`);
		const b = DateSet.fromText(`{${D_C}}`);
		assert.equal(a.lt(b), true);
		assert.equal(b.gt(a), true);
		a.free();
		b.free();
	});

	it('le / ge for equal sets', () => {
		const a = DateSet.fromText(`{${D_A}, ${D_B}}`);
		const b = DateSet.fromText(`{${D_A}, ${D_B}}`);
		assert.equal(a.le(b), true);
		assert.equal(a.ge(b), true);
		a.free();
		b.free();
	});
});

// -------------------------------------------------------------------------
// SHIFT & SCALE
// -------------------------------------------------------------------------

describe('DateSet - shiftScale', () => {
	it('shift by 10 days moves dates forward', () => {
		const s = DateSet.fromText(`{${D_A}}`); // day 0
		const shifted = s.shift(10);
		assert.equal(shifted.startValue(), 10); // now day 10
		s.free();
		shifted.free();
	});
});
