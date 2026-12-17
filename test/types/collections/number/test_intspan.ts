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
import { IntSpan } from '../../../../core/objects/objects.generated.js';

before(async () => {
	await initMeos();
});

describe('IntSpan - Construction', () => {
	it('fromString returns a non-zero pointer', () => {
		const s = IntSpan.fromText('[1, 10)');
		assert.ok(s.ptr !== 0);
		s.free();
	});

	it('toString round-trips WKT', () => {
		const s = IntSpan.fromText('[1, 10)');
		assert.equal(s.toString(), '[1, 10)');
		s.free();
	});

	it('fromBounds constructs a valid span', () => {
		const s = IntSpan.make(1, 10);
		assert.equal(s.toString(), '[1, 10)');
		s.free();
	});

	it('fromBounds with inclusive upper', () => {
		const s = IntSpan.make(1, 10, true, true);
		assert.equal(s.toString(), '[1, 11)'); // MEOS normalises to half-open for integers
		s.free();
	});

	it('fromHexWKB round-trips through asHexWKB', () => {
		const s1 = IntSpan.fromText('[1, 10)');
		const hex = s1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const s2 = IntSpan.fromHexWKB(hex);
		assert.equal(s2.toString(), s1.toString());
		s1.free();
		s2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const s1 = IntSpan.fromText('[1, 10)');
		const wkb = s1.asBinary();
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), s1.asHexWKB());
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		const s2 = IntSpan.fromBinary(wkb);
		assert.equal(s2.toString(), s1.toString());
		s1.free();
		s2.free();
	});

	it('copy produces a distinct pointer with identical WKT', () => {
		const s = IntSpan.fromText('[1, 10)');
		const c = s.copy();
		assert.notEqual(s.ptr, c.ptr);
		assert.equal(c.toString(), s.toString());
		s.free();
		c.free();
	});
});

describe('IntSpan - Accessors', () => {
	it('lower and upper return integer bounds', () => {
		const s = IntSpan.fromText('[1, 10)');
		assert.equal(s.lower(), 1);
		assert.equal(s.upper(), 10);
		s.free();
	});

	it('lowerInc / upperInc match WKT brackets', () => {
		const s = IntSpan.fromText('[1, 10)');
		assert.equal(s.lowerInc(), true);
		assert.equal(s.upperInc(), false);
		s.free();
	});

	it('width returns upper - lower', () => {
		const s = IntSpan.fromText('[1, 10)');
		assert.equal(s.width(), 9);
		s.free();
	});

	it('hash returns a number', () => {
		const s = IntSpan.fromText('[1, 10)');
		assert.equal(typeof s.hash(), 'number');
		s.free();
	});
});

describe('IntSpan - Conversions', () => {
	it('toFloatSpan returns a non-zero pointer', () => {
		const s = IntSpan.fromText('[1, 10)');
		const ptr = s.toFloatspan();
		assert.ok(ptr !== null);
		s.free();
	});

	it('toSpanSet returns a non-zero pointer', () => {
		const s = IntSpan.fromText('[1, 10)');
		const ptr = s.toSpanset();
		assert.ok(ptr !== null);
		s.free();
	});

	it('expand grows the span', () => {
		const s = IntSpan.fromText('[5, 10)');
		const e = s.expand(3);
		assert.equal(e!.lower(), 2);
		assert.equal(e!.upper(), 13);
		s.free();
		e!.free();
	});
});

describe('IntSpan - Topological predicates', () => {
	it('isAdjacent: [1,5) and [5,10) are adjacent', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[5, 10)');
		assert.equal(a.adjacent(b), true);
		a.free();
		b.free();
	});

	it('isAdjacent: [1,5) and [6,10) are not adjacent', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[6, 10)');
		assert.equal(a.adjacent(b), false);
		a.free();
		b.free();
	});

	it('isContainedIn: [2,5) is contained in [1,10)', () => {
		const a = IntSpan.fromText('[2, 5)');
		const b = IntSpan.fromText('[1, 10)');
		assert.equal(a.contained(b), true);
		a.free();
		b.free();
	});

	it('contains: [1,10) contains [2,5)', () => {
		const a = IntSpan.fromText('[1, 10)');
		const b = IntSpan.fromText('[2, 5)');
		assert.equal(a.contains(b), true);
		a.free();
		b.free();
	});

	it('overlaps: [1,5) and [3,8) overlap', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[3, 8)');
		assert.equal(a.overlaps(b), true);
		a.free();
		b.free();
	});

	it('overlaps: [1,5) and [7,10) do not overlap', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[7, 10)');
		assert.equal(a.overlaps(b), false);
		a.free();
		b.free();
	});
});

describe('IntSpan - Position predicates', () => {
	it('isBefore: [1,5) is before [6,10)', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[6, 10)');
		assert.equal(a.left(b), true);
		a.free();
		b.free();
	});

	it('isAfter: [6,10) is after [1,5)', () => {
		const a = IntSpan.fromText('[6, 10)');
		const b = IntSpan.fromText('[1, 5)');
		assert.equal(a.right(b), true);
		a.free();
		b.free();
	});

	it('isOverOrBefore: [1,5) overleft [3,8)', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[3, 8)');
		assert.equal(a.overleft(b), true);
		a.free();
		b.free();
	});

	it('isOverOrAfter: [5,10) overright [1,6)', () => {
		const a = IntSpan.fromText('[5, 10)');
		const b = IntSpan.fromText('[1, 6)');
		assert.equal(a.overright(b), true);
		a.free();
		b.free();
	});
});

describe('IntSpan - Distance', () => {
	it('distance is 0 for overlapping spans', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[3, 8)');
		assert.equal(a.distance(b), 0);
		a.free();
		b.free();
	});

	it('distance between disjoint spans', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[8, 12)');
		assert.equal(a.distance(b), 4); // [1,5)→[1,4] inclusive; gap to [8,12)→[8,11] = 8-4=4
		a.free();
		b.free();
	});
});

describe('IntSpan - Set operations', () => {
	it('intersection returns overlapping region', () => {
		const a = IntSpan.fromText('[1, 8)');
		const b = IntSpan.fromText('[4, 12)');
		const r = a.intersection(b) as IntSpan | null;
		assert.ok(r !== null);
		assert.equal(r.lower(), 4);
		assert.equal(r.upper(), 8);
		a.free();
		b.free();
		r!.free();
	});

	it('intersection returns null for disjoint spans', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[8, 12)');
		assert.equal(a.intersection(b), null);
		a.free();
		b.free();
	});

	it('minus returns non-zero ptr', () => {
		const a = IntSpan.fromText('[1, 10)');
		const b = IntSpan.fromText('[4, 7)');
		const ptr = a.minus(b);
		assert.ok(ptr !== null);
		a.free();
		b.free();
	});

	it('union returns non-zero ptr', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[3, 8)');
		const ptr = a.union(b);
		assert.ok(ptr !== null);
		a.free();
		b.free();
	});
});

describe('IntSpan - Comparisons', () => {
	it('eq: same span is equal', () => {
		const a = IntSpan.fromText('[1, 10)');
		const b = IntSpan.fromText('[1, 10)');
		assert.equal(a.eq(b), true);
		a.free();
		b.free();
	});

	it('ne: different spans', () => {
		const a = IntSpan.fromText('[1, 10)');
		const b = IntSpan.fromText('[2, 10)');
		assert.equal(a.ne(b), true);
		a.free();
		b.free();
	});

	it('lt / gt order', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[3, 8)');
		assert.equal(a.lt(b), true);
		assert.equal(b.gt(a), true);
		a.free();
		b.free();
	});

	it('le / ge', () => {
		const a = IntSpan.fromText('[1, 5)');
		const b = IntSpan.fromText('[1, 5)');
		assert.equal(a.le(b), true);
		assert.equal(a.ge(b), true);
		a.free();
		b.free();
	});
});

describe('IntSpan - shiftScale', () => {
	it('shift only: lower moves by shift amount', () => {
		const s = IntSpan.fromText('[1, 5)');
		const r = s.shift(10);
		assert.equal(r.lower(), 11);
		assert.equal(r.upper(), 15);
		s.free();
		r.free();
	});

	it('scale only: width is adjusted', () => {
		const s = IntSpan.fromText('[1, 5)');
		const r = s.scale(8);
		assert.equal(r.lower(), 1);
		assert.equal(r.width(), 9);
		s.free();
		r.free();
	});

	it('shift and scale together', () => {
		const s = IntSpan.fromText('[1, 5)');
		const r = s.shiftScale(10, 8);
		assert.equal(r.lower(), 11);
		assert.equal(r.width(), 9);
		s.free();
		r.free();
	});
});
