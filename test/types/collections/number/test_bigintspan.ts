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
import { meos_free } from '../../../../core/functions/functions.generated.js';
import { BigIntSpan } from '../../../../core/objects/objects.generated.js';

before(async () => {
	await initMeos();
});

describe('BigIntSpan - Construction', () => {
	it('fromString returns a non-zero pointer', () => {
		const s = BigIntSpan.fromText('[1, 10)');
		assert.ok(s.ptr !== 0);
		s.free();
	});

	it('toString round-trips WKT', () => {
		const s = BigIntSpan.fromText('[1, 10)');
		assert.equal(s.toString(), '[1, 10)');
		s.free();
	});

	it('fromBounds constructs a valid span', () => {
		const s = BigIntSpan.make(1n, 10n);
		assert.equal(s.toString(), '[1, 10)');
		s.free();
	});

	it('fromBounds with inclusive upper normalises to half-open', () => {
		const s = BigIntSpan.make(1n, 10n, true, true);
		assert.equal(s.toString(), '[1, 11)');
		s.free();
	});

	it('fromHexWKB round-trips through asHexWKB', () => {
		const s1 = BigIntSpan.fromText('[1, 10)');
		const hex = s1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const s2 = BigIntSpan.fromHexWKB(hex);
		assert.equal(s2.toString(), s1.toString());
		s1.free();
		s2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const s1 = BigIntSpan.fromText('[1, 10)');
		const wkb = s1.asBinary();
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), s1.asHexWKB());
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		const s2 = BigIntSpan.fromBinary(wkb);
		assert.equal(s2.toString(), s1.toString());
		s1.free();
		s2.free();
	});

	it('copy produces a distinct pointer with identical WKT', () => {
		const s = BigIntSpan.fromText('[1, 10)');
		const c = s.copy();
		assert.notEqual(s.ptr, c.ptr);
		assert.equal(c.toString(), s.toString());
		s.free();
		c.free();
	});
});

describe('BigIntSpan - Accessors', () => {
	it('lower and upper return integer bounds', () => {
		const s = BigIntSpan.fromText('[1, 10)');
		assert.equal(s.lower(), 1n);
		assert.equal(s.upper(), 10n);
		s.free();
	});

	it('lowerInc / upperInc match WKT brackets', () => {
		const s = BigIntSpan.fromText('[1, 10)');
		assert.equal(s.lowerInc(), true);
		assert.equal(s.upperInc(), false);
		s.free();
	});

	it('width returns upper - lower', () => {
		const s = BigIntSpan.fromText('[1, 10)');
		assert.equal(s.width(), 9n);
		s.free();
	});

	it('hash returns a number', () => {
		const s = BigIntSpan.fromText('[1, 10)');
		assert.equal(typeof s.hash(), 'number');
		s.free();
	});
});

describe('BigIntSpan - Topological predicates', () => {
	it('isAdjacent: [1,5) and [5,10) are adjacent', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[5, 10)');
		assert.equal(a.adjacent(b), true);
		a.free();
		b.free();
	});

	it('isAdjacent: [1,5) and [6,10) are not adjacent', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[6, 10)');
		assert.equal(a.adjacent(b), false);
		a.free();
		b.free();
	});

	it('isContainedIn: [2,5) is contained in [1,10)', () => {
		const a = BigIntSpan.fromText('[2, 5)');
		const b = BigIntSpan.fromText('[1, 10)');
		assert.equal(a.contained(b), true);
		a.free();
		b.free();
	});

	it('contains: [1,10) contains [2,5)', () => {
		const a = BigIntSpan.fromText('[1, 10)');
		const b = BigIntSpan.fromText('[2, 5)');
		assert.equal(a.contains(b), true);
		a.free();
		b.free();
	});

	it('overlaps: [1,5) and [3,8) overlap', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[3, 8)');
		assert.equal(a.overlaps(b), true);
		a.free();
		b.free();
	});

	it('overlaps: [1,5) and [7,10) do not overlap', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[7, 10)');
		assert.equal(a.overlaps(b), false);
		a.free();
		b.free();
	});
});

describe('BigIntSpan - Position predicates', () => {
	it('isBefore: [1,5) is before [6,10)', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[6, 10)');
		assert.equal(a.left(b), true);
		a.free();
		b.free();
	});

	it('isAfter: [6,10) is after [1,5)', () => {
		const a = BigIntSpan.fromText('[6, 10)');
		const b = BigIntSpan.fromText('[1, 5)');
		assert.equal(a.right(b), true);
		a.free();
		b.free();
	});

	it('isOverOrBefore: [1,5) overleft [3,8)', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[3, 8)');
		assert.equal(a.overleft(b), true);
		a.free();
		b.free();
	});

	it('isOverOrAfter: [5,10) overright [1,6)', () => {
		const a = BigIntSpan.fromText('[5, 10)');
		const b = BigIntSpan.fromText('[1, 6)');
		assert.equal(a.overright(b), true);
		a.free();
		b.free();
	});
});

describe('BigIntSpan - Distance', () => {
	it('distance is 0 for overlapping spans', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[3, 8)');
		assert.equal(a.distance(b), 0n);
		a.free();
		b.free();
	});

	it('distance between disjoint spans', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[8, 12)');
		assert.equal(a.distance(b), 4n);
		a.free();
		b.free();
	});
});

describe('BigIntSpan - Set operations', () => {
	it('intersection returns overlapping region', () => {
		const a = BigIntSpan.fromText('[1, 8)');
		const b = BigIntSpan.fromText('[4, 12)');
		const r = a.intersection(b) as BigIntSpan | null;
		assert.ok(r !== null);
		assert.equal(r!.lower(), 4n);
		assert.equal(r!.upper(), 8n);
		a.free(); b.free(); r!.free();
	});

	it('intersection returns null for disjoint spans', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[8, 12)');
		assert.equal(a.intersection(b), null);
		a.free();
		b.free();
	});

	it('minus returns non-zero ptr', () => {
		const a = BigIntSpan.fromText('[1, 10)');
		const b = BigIntSpan.fromText('[4, 7)');
		const ptr = a.minus(b);
		assert.ok(ptr !== null);
		ptr!.free();
		a.free();
		b.free();
	});

	it('union returns non-zero ptr', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[3, 8)');
		const ptr = a.union(b);
		assert.ok(ptr !== null);
		ptr!.free();
		a.free();
		b.free();
	});
});

describe('BigIntSpan - Comparisons', () => {
	it('eq: same span is equal', () => {
		const a = BigIntSpan.fromText('[1, 10)');
		const b = BigIntSpan.fromText('[1, 10)');
		assert.equal(a.eq(b), true);
		a.free();
		b.free();
	});

	it('ne: different spans', () => {
		const a = BigIntSpan.fromText('[1, 10)');
		const b = BigIntSpan.fromText('[2, 10)');
		assert.equal(a.ne(b), true);
		a.free();
		b.free();
	});

	it('lt / gt order', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[3, 8)');
		assert.equal(a.lt(b), true);
		assert.equal(b.gt(a), true);
		a.free();
		b.free();
	});

	it('le / ge', () => {
		const a = BigIntSpan.fromText('[1, 5)');
		const b = BigIntSpan.fromText('[1, 5)');
		assert.equal(a.le(b), true);
		assert.equal(a.ge(b), true);
		a.free();
		b.free();
	});
});

describe('BigIntSpan - expand / shiftScale', () => {
	it('expand grows the span on each side', () => {
		const s = BigIntSpan.fromText('[5, 10)');
		const e = s.expand(3n);
		assert.equal(e!.lower(), 2n);
		assert.equal(e!.upper(), 13n);
		s.free();
		e!.free();
	});

	it('shift only: lower moves by shift amount', () => {
		const s = BigIntSpan.fromText('[1, 5)');
		const r = s.shift(10n);
		assert.equal(r.lower(), 11n);
		assert.equal(r.upper(), 15n);
		s.free();
		r.free();
	});

	it('scale only: width is adjusted', () => {
		const s = BigIntSpan.fromText('[1, 5)');
		const r = s.scale(8n);
		assert.equal(r.lower(), 1n);
		assert.equal(r.width(), 9n);
		s.free();
		r.free();
	});

	it('shift and scale together', () => {
		const s = BigIntSpan.fromText('[1, 5)');
		const r = s.shiftScale(10n, 8n);
		assert.equal(r.lower(), 11n);
		assert.equal(r.width(), 9n);
		s.free();
		r.free();
	});
});
