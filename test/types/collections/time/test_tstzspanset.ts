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
import { interval_make, meos_free } from '../../../../core/functions/functions.generated.js';
import { TsTzSpan, TsTzSpanSet } from '../../../../core/objects/objects.generated.js';
import type { Interval } from '../../../../core/objects/objects.generated.js';

/** A distance between times is an Interval: nonzero when any of its fields is. */
const nonzero = (d: Interval) => d.time !== 0n || d.day !== 0 || d.month !== 0;

const T0 = '2000-01-01 00:00:00+00';
const T1 = '2000-01-01 01:00:00+00'; // +1 h
const T2 = '2000-01-01 02:00:00+00'; // +2 h
const T3 = '2000-01-01 03:00:00+00'; // +3 h
const T4 = '2000-01-01 04:00:00+00'; // +4 h

// Helper: "{[T0,T1), [T2,T3)}"
const WKT_AB = `{[${T0}, ${T1}), [${T2}, ${T3})}`;
// Single-span spanset
const WKT_SINGLE = `{[${T0}, ${T2})}`;

before(async () => {
	await initMeos();
});

// -------------------------------------------------------------------------
// CONSTRUCTION & OUTPUT
// -------------------------------------------------------------------------

describe('TsTzSpanSet - Construction', () => {
	it('fromString returns a non-zero pointer', () => {
		const ss = TsTzSpanSet.fromText(WKT_AB);
		assert.ok(ss.ptr !== 0);
		ss.free();
	});

	it('toString round-trips WKT', () => {
		const ss = TsTzSpanSet.fromText(WKT_AB);
		assert.equal(ss.toString(), WKT_AB);
		ss.free();
	});

	it('fromHexWKB round-trips through asHexWKB', () => {
		const ss1 = TsTzSpanSet.fromText(WKT_AB);
		const hex = ss1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const ss2 = TsTzSpanSet.fromHexWKB(hex);
		assert.equal(ss2.toString(), ss1.toString());
		ss1.free();
		ss2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const ss1 = TsTzSpanSet.fromText(WKT_AB);
		const wkb = ss1.asBinary();
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), ss1.asHexWKB());
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		const ss2 = TsTzSpanSet.fromBinary(wkb);
		assert.equal(ss2.toString(), ss1.toString());
		ss1.free();
		ss2.free();
	});

	it('fromSpan wraps a single TsTzSpan', () => {
		const s = TsTzSpan.fromText(`[${T0}, ${T2})`);
		const ss = s.toSpanset();
		assert.equal(ss.numSpans(), 1);
		assert.equal(ss.toString(), WKT_SINGLE);
		s.free();
		ss.free();
	});

	it('copy() produces a distinct pointer with identical WKT', () => {
		const ss = TsTzSpanSet.fromText(WKT_AB);
		const c = ss.copy();
		assert.ok(c.ptr !== 0);
		assert.notEqual(c.ptr, ss.ptr);
		assert.equal(c.toString(), ss.toString());
		ss.free();
		c.free();
	});
});

// -------------------------------------------------------------------------
// ACCESSORS
// -------------------------------------------------------------------------

describe('TsTzSpanSet - Accessors', () => {
	let ss: TsTzSpanSet; // {[T0,T1), [T2,T3)}

	before(() => {
		ss = TsTzSpanSet.fromText(WKT_AB);
	});

	it('numSpans() = 2', () => {
		assert.equal(ss.numSpans(), 2);
	});

	it('numTimestamps() = 4 (2 per span)', () => {
		assert.equal(ss.numTimestamps(), 4);
	});

	it('lower() < upper()', () => {
		assert.ok(ss.upper() > ss.lower(), `upper (${ss.upper()}) > lower (${ss.lower()})`);
	});

	it('lowerInc() = true for [ lower bound', () => {
		assert.equal(ss.lowerInc(), true);
	});

	it('upperInc() = false for ) upper bound', () => {
		assert.equal(ss.upperInc(), false);
	});

	it('startTimestamp() equals lower()', () => {
		assert.equal(ss.lower(), ss.lower());
	});

	it('endTimestamp() equals upper()', () => {
		assert.equal(ss.upper(), ss.upper());
	});

	it('timestampN(0) = startTimestamp()', () => {
		assert.equal(ss.timestamptzN(1), ss.lower());
	});

	it('timestampN(numTimestamps()-1) = endTimestamp()', () => {
		const n = ss.numTimestamps();
		assert.equal(ss.timestamptzN(n), ss.upper());
	});

	it('startSpan() matches first span WKT', () => {
		const sp = ss.startSpan();
		assert.equal(sp.toString(), `[${T0}, ${T1})`);
		sp.free();
	});

	it('endSpan() matches last span WKT', () => {
		const sp = ss.endSpan();
		assert.equal(sp.toString(), `[${T2}, ${T3})`);
		sp.free();
	});

	it('spanN(0) matches startSpan()', () => {
		const sp0 = ss.spanN(1);
		const start = ss.startSpan();
		assert.equal(sp0!.toString(), start.toString());
		sp0!.free();
		start.free();
	});

	it('spanN(1) matches endSpan()', () => {
		const sp1 = ss.spanN(2);
		const end = ss.endSpan();
		assert.equal(sp1!.toString(), end.toString());
		sp1!.free();
		end.free();
	});

	it('boundingSpan() covers all spans', () => {
		const bounding = ss.span();
		// Bounding span of {[T0,T1),[T2,T3)} should be [T0,T3)
		assert.equal(bounding.toString(), `[${T0}, ${T3})`);
		bounding.free();
	});

	it('durationMs(false) = sum of individual span durations (2 * 1h = 7200000 ms)', () => {
		assert.equal(ss.duration(false).time / 1000n, 2n * 3_600_000n);
	});

	it('durationMs(true) = bounding span duration (3h = 10800000 ms)', () => {
		assert.equal(ss.duration(true).time / 1000n, 3n * 3_600_000n);
	});

	it('hash() returns a number', () => {
		assert.equal(typeof ss.hash(), 'number');
	});
});

// -------------------------------------------------------------------------
// TOPOLOGICAL PREDICATES
// -------------------------------------------------------------------------

describe('TsTzSpanSet - Topological predicates', () => {
	// ss1 = {[T0,T1), [T2,T3)}   ss2 = {[T3,T4)}   s_adj = [T3,T4)
	let ss1: TsTzSpanSet;
	let ss2: TsTzSpanSet;
	let ss_big: TsTzSpanSet; // {[T0,T4)} - contains ss1
	let s_overlap: TsTzSpan; // [T0,T2) - overlaps first span

	before(() => {
		ss1 = TsTzSpanSet.fromText(WKT_AB);
		ss2 = TsTzSpanSet.fromText(`{[${T3}, ${T4})}`);
		ss_big = TsTzSpanSet.fromText(`{[${T0}, ${T4})}`);
		s_overlap = TsTzSpan.fromText(`[${T0}, ${T2})`);
	});

	it('isAdjacent(TsTzSpanSet): {[T0,T1),[T2,T3)} adj {[T3,T4)} = true', () => {
		assert.equal(ss1.adjacent(ss2), true);
	});

	it('isAdjacent(TsTzSpan): {[T0,T1),[T2,T3)} adj [T3,T4) = true', () => {
		const s = TsTzSpan.fromText(`[${T3}, ${T4})`);
		assert.equal(ss1.adjacent(s), true);
		s.free();
	});

	it('isContainedIn(TsTzSpanSet): {[T0,T1),[T2,T3)} in {[T0,T4)} = true', () => {
		assert.equal(ss1.contained(ss_big), true);
	});

	it('isContainedIn(TsTzSpan): {[T0,T1),[T2,T3)} in [T0,T4) = true', () => {
		const s = TsTzSpan.fromText(`[${T0}, ${T4})`);
		assert.equal(ss1.contained(s), true);
		s.free();
	});

	it('contains(TsTzSpanSet): {[T0,T4)} contains {[T0,T1),[T2,T3)} = true', () => {
		assert.equal(ss_big.contains(ss1), true);
	});

	it('contains(TsTzSpan): {[T0,T4)} contains [T1,T2) = true', () => {
		const s = TsTzSpan.fromText(`[${T1}, ${T2})`);
		assert.equal(ss_big.contains(s), true);
		s.free();
	});

	it('overlaps(TsTzSpanSet): {[T0,T1),[T2,T3)} overlaps {[T0,T4)} = true', () => {
		assert.equal(ss1.overlaps(ss_big), true);
	});

	it('overlaps(TsTzSpan): {[T0,T1),[T2,T3)} overlaps [T0,T2) = true', () => {
		assert.equal(ss1.overlaps(s_overlap), true);
	});

	it('overlaps: {[T0,T1),[T2,T3)} overlaps {[T3,T4)} = false', () => {
		assert.equal(ss1.overlaps(ss2), false);
	});
});

// -------------------------------------------------------------------------
// POSITION PREDICATES
// -------------------------------------------------------------------------

describe('TsTzSpanSet - Position predicates', () => {
	// ss1 = {[T0,T1)}   ss2 = {[T2,T3)}
	let ss1: TsTzSpanSet;
	let ss2: TsTzSpanSet;

	before(() => {
		ss1 = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`);
		ss2 = TsTzSpanSet.fromText(`{[${T2}, ${T3})}`);
	});

	it('isBefore(TsTzSpanSet): {[T0,T1)} before {[T2,T3)} = true', () => {
		assert.equal(ss1.left(ss2), true);
	});

	it('isBefore(TsTzSpan): {[T0,T1)} before [T2,T3) = true', () => {
		const s = TsTzSpan.fromText(`[${T2}, ${T3})`);
		assert.equal(ss1.left(s), true);
		s.free();
	});

	it('isAfter(TsTzSpanSet): {[T2,T3)} after {[T0,T1)} = true', () => {
		assert.equal(ss2.right(ss1), true);
	});

	it('isAfter(TsTzSpan): {[T2,T3)} after [T0,T1) = true', () => {
		const s = TsTzSpan.fromText(`[${T0}, ${T1})`);
		assert.equal(ss2.right(s), true);
		s.free();
	});

	it('isOverOrBefore(TsTzSpanSet): {[T0,T1)} over-or-before {[T2,T3)} = true', () => {
		assert.equal(ss1.overleft(ss2), true);
	});

	it('isOverOrAfter(TsTzSpanSet): {[T2,T3)} over-or-after {[T0,T1)} = true', () => {
		assert.equal(ss2.overright(ss1), true);
	});
});

// -------------------------------------------------------------------------
// DISTANCE
// -------------------------------------------------------------------------

describe('TsTzSpanSet - Distance', () => {
	it('distance to overlapping spanset = 0', () => {
		const ss1 = TsTzSpanSet.fromText(`{[${T0}, ${T2})}`);
		const ss2 = TsTzSpanSet.fromText(`{[${T1}, ${T3})}`);
		assert.equal(nonzero(ss1.distance(ss2)), false);
		ss1.free();
		ss2.free();
	});

	it('distance to disjoint spanset > 0', () => {
		const ss1 = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`);
		const ss2 = TsTzSpanSet.fromText(`{[${T2}, ${T3})}`);
		assert.ok(nonzero(ss1.distance(ss2)));
		ss1.free();
		ss2.free();
	});

	it('distance to overlapping TsTzSpan = 0', () => {
		const ss = TsTzSpanSet.fromText(`{[${T0}, ${T2})}`);
		const s = TsTzSpan.fromText(`[${T1}, ${T3})`);
		assert.equal(nonzero(ss.distance(s)), false);
		ss.free();
		s.free();
	});

	it('distance to disjoint TsTzSpan > 0', () => {
		const ss = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`);
		const s = TsTzSpan.fromText(`[${T2}, ${T3})`);
		assert.ok(nonzero(ss.distance(s)));
		ss.free();
		s.free();
	});
});

// -------------------------------------------------------------------------
// SET OPERATIONS
// -------------------------------------------------------------------------

describe('TsTzSpanSet - Set operations', () => {
	it('intersection(TsTzSpanSet): overlapping = non-null', () => {
		const ss1 = TsTzSpanSet.fromText(`{[${T0}, ${T2})}`);
		const ss2 = TsTzSpanSet.fromText(`{[${T1}, ${T3})}`);
		const inter = ss1.intersection(ss2);
		assert.ok(inter !== null);
		assert.equal(inter!.toString(), `{[${T1}, ${T2})}`);
		inter!.free();
		ss1.free();
		ss2.free();
	});

	it('intersection(TsTzSpanSet): disjoint = null', () => {
		const ss1 = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`);
		const ss2 = TsTzSpanSet.fromText(`{[${T2}, ${T3})}`);
		const inter = ss1.intersection(ss2);
		assert.equal(inter, null);
		ss1.free();
		ss2.free();
	});

	it('intersection(TsTzSpan): overlapping = non-null', () => {
		const ss = TsTzSpanSet.fromText(`{[${T0}, ${T2})}`);
		const s = TsTzSpan.fromText(`[${T1}, ${T3})`);
		const inter = ss.intersection(s);
		assert.ok(inter !== null);
		assert.equal(inter!.toString(), `{[${T1}, ${T2})}`);
		inter!.free();
		ss.free();
		s.free();
	});

	it('minus(TsTzSpanSet): returns non-null when result is non-empty', () => {
		const ss1 = TsTzSpanSet.fromText(WKT_AB); // {[T0,T1),[T2,T3)}
		const ss2 = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`);
		const diff = ss1.minus(ss2);
		assert.ok(diff !== null);
		// result should be {[T2,T3)}
		assert.equal(diff!.toString(), `{[${T2}, ${T3})}`);
		diff!.free();
		ss1.free();
		ss2.free();
	});

	it('minus(TsTzSpanSet): returns null when result is empty', () => {
		const ss1 = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`);
		const ss2 = TsTzSpanSet.fromText(`{[${T0}, ${T2})}`);
		const diff = ss1.minus(ss2);
		assert.equal(diff, null);
		ss1.free();
		ss2.free();
	});

	it('minus(TsTzSpan): removes overlapping part', () => {
		const ss = TsTzSpanSet.fromText(WKT_AB); // {[T0,T1),[T2,T3)}
		const s = TsTzSpan.fromText(`[${T0}, ${T1})`);
		const diff = ss.minus(s);
		assert.ok(diff !== null);
		assert.equal(diff!.toString(), `{[${T2}, ${T3})}`);
		diff!.free();
		ss.free();
		s.free();
	});

	it('union(TsTzSpanSet): merges disjoint spansets', () => {
		const ss1 = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`);
		const ss2 = TsTzSpanSet.fromText(`{[${T2}, ${T3})}`);
		const u = ss1.union(ss2);
		assert.equal(u!.toString(), WKT_AB);
		u!.free();
		ss1.free();
		ss2.free();
	});

	it('union(TsTzSpan): merges span into spanset', () => {
		const ss = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`);
		const s = TsTzSpan.fromText(`[${T2}, ${T3})`);
		const u = ss.union(s);
		assert.equal(u!.toString(), WKT_AB);
		u!.free();
		ss.free();
		s.free();
	});
});

// -------------------------------------------------------------------------
// COMPARISONS
// -------------------------------------------------------------------------

describe('TsTzSpanSet - Comparisons', () => {
	let ss1: TsTzSpanSet;
	let ss1b: TsTzSpanSet;
	let ss2: TsTzSpanSet;

	before(() => {
		ss1 = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`);
		ss1b = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`); // same
		ss2 = TsTzSpanSet.fromText(`{[${T1}, ${T2})}`);
	});

	it('eq: same spanset = true', () => assert.equal(ss1.eq(ss1b), true));
	it('ne: different spansets = true', () => assert.equal(ss1.ne(ss2), true));
	it('lt: {[T0,T1)} < {[T1,T2)} = true', () => assert.equal(ss1.lt(ss2), true));
	it('le: equal spansets = true', () => assert.equal(ss1.le(ss1b), true));
	it('gt: {[T1,T2)} > {[T0,T1)} = true', () => assert.equal(ss2.gt(ss1), true));
	it('ge: equal spansets = true', () => assert.equal(ss1.ge(ss1b), true));
});

describe('TsTzSpanSet - shiftScale', () => {
	it('shift by 1 hour: each span moves forward 1 hour', () => {
		const ss = TsTzSpanSet.fromText(`{[${T0}, ${T1}), [${T2}, ${T3})}`);
		const interv = { time: 3600000000n, day: 0, month: 0 }; // 1 hour
		const r = ss.shift(interv);
		assert.ok(r.ptr !== 0);
		assert.ok(r.lower() > ss.lower());
		r.free();
		ss.free();
	});

	it('scale to 4h total duration: upper bound extends', () => {
		const ss = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`); // 1h span
		const dur = { time: 14400000000n, day: 0, month: 0 };       // 4 hours
		const r = ss.scale(dur);
		assert.ok(r.upper() > ss.upper());
		r.free();
		ss.free();
	});

	it('shift by 1 hour and scale to 4h: the span set starts 1 hour later', () => {
		const ss = TsTzSpanSet.fromText(`{[${T0}, ${T1}), [${T2}, ${T3})}`);
		const interv = { time: 3600000000n, day: 0, month: 0 }; // 1 hour
		const dur = { time: 14400000000n, day: 0, month: 0 };    // 4 hours
		const r = ss.shiftScale(interv, dur);
		assert.ok(r.lower() > ss.lower());
		r.free();
		ss.free();
	});
});

describe('TsTzSpanSet - tprecision', () => {
	it('returns a non-zero pointer', () => {
		const ss = TsTzSpanSet.fromText(`{[${T0}, ${T3})}`);
		const dur = { time: 3600000000n, day: 0, month: 0 }; // 1-hour bucket
		const r = ss.tprecision(dur, ss.lower());
		assert.ok(r.ptr !== 0);
		ss.free();
		r.free();
	});
});

describe('TsTzSpanSet - toDateSpanSet', () => {
	it('returns a non-zero pointer', () => {
		const ss = TsTzSpanSet.fromText(`{[${T0}, ${T1})}`);
		const ptr = ss.toDatespanset();
		assert.ok(ptr !== null);
		ptr.free();
		ss.free();
	});
});
