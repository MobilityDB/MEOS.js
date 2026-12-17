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
import { BigIntSpan, BigIntSpanSet } from '../../../../core/objects/objects.generated.js';

before(async () => {
	await initMeos();
});

const WKT_AB = '{[1, 5), [8, 12)}';

describe('BigIntSpanSet - Construction', () => {
	it('fromString returns a non-zero pointer', () => {
		const ss = BigIntSpanSet.fromText(WKT_AB);
		assert.ok(ss.ptr !== 0);
		ss.free();
	});

	it('toString round-trips WKT', () => {
		const ss = BigIntSpanSet.fromText(WKT_AB);
		assert.equal(ss.toString(), WKT_AB);
		ss.free();
	});

	it('fromHexWKB round-trips through asHexWKB', () => {
		const ss1 = BigIntSpanSet.fromText(WKT_AB);
		const hex = ss1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const ss2 = BigIntSpanSet.fromHexWKB(hex);
		assert.equal(ss2.toString(), ss1.toString());
		ss1.free();
		ss2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const ss1 = BigIntSpanSet.fromText(WKT_AB);
		const wkb = ss1.asBinary();
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), ss1.asHexWKB());
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		const ss2 = BigIntSpanSet.fromBinary(wkb);
		assert.equal(ss2.toString(), ss1.toString());
		ss1.free();
		ss2.free();
	});

	it('fromSpan wraps a single BigIntSpan', () => {
		const s = BigIntSpan.make(1n, 8n);
		const ss = s.toSpanset();
		assert.equal(ss.numSpans(), 1);
		assert.equal(ss.lower(), 1n);
		assert.equal(ss.upper(), 8n);
		s.free();
		ss.free();
	});

	it('copy produces a distinct pointer with identical WKT', () => {
		const ss = BigIntSpanSet.fromText(WKT_AB);
		const c = ss.copy();
		assert.ok(c.ptr !== 0);
		assert.notEqual(c.ptr, ss.ptr);
		assert.equal(c.toString(), ss.toString());
		ss.free();
		c.free();
	});
});

describe('BigIntSpanSet - Accessors', () => {
	it('numSpans returns 2', () => {
		const ss = BigIntSpanSet.fromText(WKT_AB);
		assert.equal(ss.numSpans(), 2);
		ss.free();
	});

	it('lower and upper return outer bounds', () => {
		const ss = BigIntSpanSet.fromText(WKT_AB);
		assert.equal(ss.lower(), 1n);
		assert.equal(ss.upper(), 12n);
		ss.free();
	});

	it('width (sum of spans)', () => {
		const ss = BigIntSpanSet.fromText(WKT_AB);
		// [1,5) = 4 wide, [8,12) = 4 wide → total = 8
		assert.equal(ss.width(), 8n);
		ss.free();
	});

	it('width (bounding span)', () => {
		const ss = BigIntSpanSet.fromText(WKT_AB);
		// bounding [1,12) = 11 wide
		assert.equal(ss.width(true), 11n);
		ss.free();
	});

	it('spanN returns correct span', () => {
		const ss = BigIntSpanSet.fromText(WKT_AB);
		const s = ss.spanN(1);
		assert.ok(s!.ptr !== 0);
		assert.equal(s!.lower(), 1n);
		assert.equal(s!.upper(), 5n);
		ss.free();
		s!.free();
	});
});

describe('BigIntSpanSet - Distance', () => {
	it('distance to BigIntSpan returns 0 when overlapping', () => {
		const ss = BigIntSpanSet.fromText(WKT_AB);
		const s = BigIntSpan.fromText('[3, 6)');
		assert.equal(ss.distance(s), 0n);
		ss.free();
		s.free();
	});

	it('distance to BigIntSpan returns gap', () => {
		const ss = BigIntSpanSet.fromText('{[1, 3), [10, 15)}');
		const s = BigIntSpan.fromText('[20, 30)'); // outside bounding span [1, 15)
		assert.ok(ss.distance(s) > 0);
		ss.free();
		s.free();
	});

	it('distance to BigIntSpanSet returns 0 when overlapping', () => {
		const ss1 = BigIntSpanSet.fromText(WKT_AB);
		const ss2 = BigIntSpanSet.fromText('{[3, 6)}');
		assert.equal(ss1.distance(ss2), 0n);
		ss1.free();
		ss2.free();
	});
});

describe('BigIntSpanSet - Set operations', () => {
	it('intersection returns overlapping region', () => {
		const ss = BigIntSpanSet.fromText(WKT_AB);
		const s = BigIntSpan.fromText('[3, 6)');
		const r = ss.intersection(s);
		assert.ok(r !== null);
		ss.free(); s.free(); r!.free();
	});

	it('union contains elements from both', () => {
		const ss = BigIntSpanSet.fromText(WKT_AB);
		const s = BigIntSpan.fromText('[20, 25)');
		const r = ss.union(s);
		assert.ok(r!.numSpans() >= 2);
		r!.free();
		ss.free();
		s.free();
	});
});

describe('BigIntSpanSet - Comparisons', () => {
	it('eq: same span set is equal', () => {
		const a = BigIntSpanSet.fromText(WKT_AB);
		const b = BigIntSpanSet.fromText(WKT_AB);
		assert.equal(a.eq(b), true);
		a.free();
		b.free();
	});

	it('ne: different span sets', () => {
		const a = BigIntSpanSet.fromText(WKT_AB);
		const b = BigIntSpanSet.fromText('{[2, 5), [8, 12)}');
		assert.equal(a.ne(b), true);
		a.free();
		b.free();
	});
});

describe('BigIntSpanSet - shiftScale', () => {
	it('shift only', () => {
		const ss = BigIntSpanSet.fromText('{[1, 5), [8, 12)}');
		const r = ss.shift(10n);
		assert.equal(r.lower(), 11n);
		ss.free();
		r.free();
	});

	it('scale only: width adjusts', () => {
		const ss = BigIntSpanSet.fromText('{[0, 10)}');
		const r = ss.scale(20n);
		assert.equal(r.lower(), 0n);
		assert.equal(r.width(), 21n); // BigInt half-open: width 20 → span [0, 21)
		ss.free();
		r.free();
	});
});
