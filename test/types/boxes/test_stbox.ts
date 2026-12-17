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
import { initMeos } from '../../../core/runtime/meos.js';
import { interval_make, meos_free } from '../../../core/functions/functions.generated.js';
import {
	STBox,
	TsTzSpan,
} from '../../../core/objects/objects.generated.js';

before(async () => {
	await initMeos();
});

// Five canonical WKT variants from STBoxTest.java
const WKT_X = 'STBOX X((1,1),(2,2))';
const WKT_Z = 'STBOX Z((1,1,1),(2,2,2))';
const WKT_T = 'STBOX T([2019-09-01,2019-09-02])';
const WKT_XT = 'STBOX XT(((1,1),(2,2)),[2019-09-01,2019-09-02])';
const WKT_ZT = 'STBOX ZT(((1,1,1),(2,2,2)),[2019-09-01,2019-09-02])';
const WKT_GEO = 'GEODSTBOX X((1,1),(2,2))';

describe('STBox - Construction', () => {
	it('fromString X round-trips WKT', () => {
		const b = STBox.fromText(WKT_X);
		assert.equal(b.toString(), WKT_X);
		b.free();
	});

	it('fromString Z round-trips WKT', () => {
		const b = STBox.fromText(WKT_Z);
		assert.equal(b.toString(), WKT_Z);
		b.free();
	});

	it('fromString T round-trips WKT', () => {
		const b = STBox.fromText(WKT_T);
		assert.ok(b.toString().includes('2019-09-01'));
		b.free();
	});

	it('fromString XT round-trips WKT', () => {
		const b = STBox.fromText(WKT_XT);
		assert.ok(b.toString().startsWith('STBOX XT'));
		b.free();
	});

	it('fromString ZT round-trips WKT', () => {
		const b = STBox.fromText(WKT_ZT);
		assert.ok(b.toString().startsWith('STBOX ZT'));
		b.free();
	});

	it('fromHexWKB round-trips through asHexWKB', () => {
		const b1 = STBox.fromText(WKT_XT);
		const hex = b1.asHexWKB();
		const b2 = STBox.fromHexWKB(hex);
		assert.equal(b1.eq(b2), true);
		b1.free();
		b2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const b1 = STBox.fromText(WKT_XT);
		const wkb = b1.asBinary();
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), b1.asHexWKB());
		const b2 = STBox.fromBinary(wkb);
		assert.equal(b1.eq(b2), true);
		b1.free();
		b2.free();
	});

	it('asHexWKB round-trips without the SRID and asHexEWKB with it', () => {
		const b1 = STBox.fromText(`SRID=4326;${WKT_XT}`);
		assert.equal(b1.SRID(), 4326);
		const hex = b1.asHexWKB();
		const hexe = b1.asHexEWKB();
		// the EWKB carries the 4-byte SRID the WKB leaves out
		assert.equal(hexe.length, hex.length + 8);
		const b2 = STBox.fromHexWKB(hex);
		assert.equal(b2.SRID(), 0);
		assert.equal(b2.asHexWKB(), hex);
		const b3 = STBox.fromHexEWKB(hexe);
		assert.equal(b3.SRID(), 4326);
		assert.equal(b3.eq(b1), true);
		assert.equal(b3.asHexEWKB(), hexe);
		b1.free();
		b2.free();
		b3.free();
	});

	it('fromEWKB round-trips through asEWKB', () => {
		const b1 = STBox.fromText(`SRID=4326;${WKT_XT}`);
		const ewkb = b1.asEWKB();
		assert.equal(Buffer.from(ewkb).toString('hex').toUpperCase(), b1.asHexEWKB());
		const b2 = STBox.fromEWKB(ewkb);
		assert.equal(b2.SRID(), 4326);
		assert.equal(b1.eq(b2), true);
		b1.free();
		b2.free();
	});

	it('copy produces equal but distinct object', () => {
		const b = STBox.fromText(WKT_XT);
		const c = b.copy();
		assert.equal(b.eq(c), true);
		assert.notEqual(b.ptr, c.ptr);
		b.free();
		c.free();
	});

	it('fromTsTzSpan creates T-only box', () => {
		const sp = TsTzSpan.fromText('[2020-01-01, 2020-12-31]');
		const b = sp.toStbox();
		assert.equal(b.hasX(), false);
		assert.equal(b.hasT(), true);
		sp.free();
		b.free();
	});

	it('make builds XT box from explicit bounds', () => {
		const sp = TsTzSpan.fromText('[2020-01-01, 2020-06-01]');
		const b = STBox.make(true, false, false, 0, 1, 2, 1, 2, 0, 0, sp);
		assert.equal(b.hasX(), true);
		assert.equal(b.hasT(), true);
		assert.equal(b.hasZ(), false);
		sp.free();
		b.free();
	});
});

describe('STBox - Accessors', () => {
	it('hasX: X=true, Z=false, T=false', () => {
		const bx = STBox.fromText(WKT_X);
		const bz = STBox.fromText(WKT_Z);
		const bt = STBox.fromText(WKT_T);
		assert.equal(bx.hasX(), true);
		assert.equal(bz.hasX(), true); // Z implies X in MEOS
		assert.equal(bt.hasX(), false);
		bx.free();
		bz.free();
		bt.free();
	});

	it('hasZ: only Z and ZT boxes have Z', () => {
		const bx = STBox.fromText(WKT_X);
		const bz = STBox.fromText(WKT_Z);
		const bxt = STBox.fromText(WKT_XT);
		const bzt = STBox.fromText(WKT_ZT);
		assert.equal(bx.hasZ(), false);
		assert.equal(bz.hasZ(), true);
		assert.equal(bxt.hasZ(), false);
		assert.equal(bzt.hasZ(), true);
		bx.free();
		bz.free();
		bxt.free();
		bzt.free();
	});

	it('hasT: only T, XT, ZT have T', () => {
		const bx = STBox.fromText(WKT_X);
		const bt = STBox.fromText(WKT_T);
		const bxt = STBox.fromText(WKT_XT);
		assert.equal(bx.hasT(), false);
		assert.equal(bt.hasT(), true);
		assert.equal(bxt.hasT(), true);
		bx.free();
		bt.free();
		bxt.free();
	});

	it('isGeodetic: false for STBOX, true for GEODSTBOX', () => {
		const b = STBox.fromText(WKT_X);
		const bg = STBox.fromText(WKT_GEO);
		assert.equal(b.isGeodetic(), false);
		assert.equal(bg.isGeodetic(), true);
		b.free();
		bg.free();
	});

	it('xmin/xmax/ymin/ymax on X box', () => {
		const b = STBox.fromText(WKT_X);
		assert.equal(b.xMin(), 1);
		assert.equal(b.xMax(), 2);
		assert.equal(b.yMin(), 1);
		assert.equal(b.yMax(), 2);
		b.free();
	});

	it('zmin/zmax on Z box', () => {
		const b = STBox.fromText(WKT_Z);
		assert.equal(b.zMin(), 1);
		assert.equal(b.zMax(), 2);
		b.free();
	});

	it('tmin/tmax are non-zero for T boxes', () => {
		const b = STBox.fromText(WKT_T);
		assert.ok(b.tMin() !== 0n);
		assert.ok(b.tMax() !== 0n);
		assert.ok(b.tMax()! > b.tMin()!);
		b.free();
	});

	it('tminInc/tmaxInc are true by default', () => {
		const b = STBox.fromText(WKT_T);
		assert.equal(b.tMinInc(), true);
		assert.equal(b.tMaxInc(), true);
		b.free();
	});

	it('srid: 0 for plain STBOX, 4326 for GEODSTBOX', () => {
		const b = STBox.fromText(WKT_X);
		const bg = STBox.fromText(WKT_GEO);
		assert.equal(b.SRID(), 0);
		assert.equal(bg.SRID(), 4326);
		b.free();
		bg.free();
	});
});

describe('STBox - Spatial Reference System', () => {
	it('setSrid returns new box with updated SRID', () => {
		const b = STBox.fromText(WKT_X);
		const r = b.setSRID(5676);
		assert.equal(r.SRID(), 5676);
		b.free();
		r.free();
	});
});

describe('STBox - Conversions', () => {
	it('toTsTzSpan returns non-zero ptr for T boxes', () => {
		const b = STBox.fromText(WKT_T);
		const ptr = b.toTstzspan();
		assert.ok(ptr.ptr);
		b.free();
	});

	it('toGeoPtr returns non-zero ptr for X boxes', () => {
		const b = STBox.fromText(WKT_X);
		const ptr = b.toGeo();
		assert.ok(ptr.ptr);
		b.free();
	});
});

describe('STBox - Transformations', () => {
	it('getSpace strips temporal dimension', () => {
		const b = STBox.fromText(WKT_XT);
		const s = b.getSpace();
		assert.equal(s.hasX(), true);
		assert.equal(s.hasT(), false);
		b.free();
		s.free();
	});

	it('expandSpace grows spatial bounds', () => {
		const b = STBox.fromText(WKT_X); // X((1,1),(2,2))
		const r = b.expandSpace(1);
		assert.equal(r!.xMin(), 0);
		assert.equal(r!.xMax(), 3);
		b.free();
		r!.free();
	});

	it('round rounds coordinates to given decimal digits', () => {
		const b = STBox.fromText('STBOX X((1.1234,1.1234),(2.5678,2.5678))');
		const r = b.round(2);
		assert.ok(r.toString().includes('1.12'));
		b.free();
		r.free();
	});
});

describe('STBox - shiftTime, scaleTime and shiftScaleTime', () => {
	it('shiftTime moves the temporal dimension forward by 1 day', () => {
		const b = STBox.fromText(WKT_XT);
		const shift = { time: 0n, day: 1, month: 0 }; // 1 day
		const r = b.shiftTime(shift);
		assert.ok(r.tMin()! > b.tMin()!);
		b.free();
		r.free();
	});

	it('scaleTime stretches the temporal dimension to 2 days', () => {
		const b = STBox.fromText(WKT_XT);
		const dur = { time: 0n, day: 2, month: 0 }; // 2 days
		const r = b.scaleTime(dur);
		assert.equal(r.tMin(), b.tMin());
		assert.ok(r.tMax()! > b.tMax()!);
		b.free();
		r.free();
	});

	it('shiftScaleTime shifts by 1 day and scales to 2 days', () => {
		const b = STBox.fromText(WKT_XT);
		const shift = { time: 0n, day: 1, month: 0 }; // 1 day
		const dur = { time: 0n, day: 2, month: 0 };   // 2 days
		const r = b.shiftScaleTime(shift, dur);
		assert.ok(r.tMin()! > b.tMin()!);
		assert.ok(r.tMax()! > b.tMax()!);
		b.free();
		r.free();
	});
});

describe('STBox - Topological predicates', () => {
	it('isAdjacent: touching boxes are adjacent', () => {
		const a = STBox.fromText('STBOX X((1,1),(2,2))');
		const b = STBox.fromText('STBOX X((2,2),(3,3))');
		assert.equal(a.adjacent(b), true);
		a.free();
		b.free();
	});

	it('isAdjacent: overlapping boxes are not adjacent', () => {
		const a = STBox.fromText('STBOX X((1,1),(2,2))');
		const b = STBox.fromText('STBOX X((1,1),(3,3))');
		assert.equal(a.adjacent(b), false);
		a.free();
		b.free();
	});

	it('isContainedIn: smaller box contained in larger', () => {
		const a = STBox.fromText('STBOX X((1,1),(2,2))');
		const b = STBox.fromText('STBOX X((0,0),(3,3))');
		assert.equal(a.contained(b), true);
		a.free();
		b.free();
	});

	it('contains: larger box contains smaller', () => {
		const a = STBox.fromText('STBOX X((0,0),(3,3))');
		const b = STBox.fromText('STBOX X((1,1),(2,2))');
		assert.equal(a.contains(b), true);
		a.free();
		b.free();
	});

	it('overlaps: intersecting boxes overlap', () => {
		const a = STBox.fromText('STBOX X((1,1),(3,3))');
		const b = STBox.fromText('STBOX X((2,2),(4,4))');
		assert.equal(a.overlaps(b), true);
		a.free();
		b.free();
	});

	it('isSame: identical boxes are same', () => {
		const a = STBox.fromText(WKT_X);
		const b = STBox.fromText(WKT_X);
		assert.equal(a.same(b), true);
		a.free();
		b.free();
	});
});

describe('STBox - Position predicates', () => {
	it('isLeft / isRight on X axis', () => {
		const a = STBox.fromText('STBOX X((1,1),(2,2))');
		const b = STBox.fromText('STBOX X((3,1),(4,2))');
		assert.equal(a.left(b), true);
		assert.equal(b.right(a), true);
		a.free();
		b.free();
	});

	it('isBelow / isAbove on Y axis', () => {
		const a = STBox.fromText('STBOX X((1,1),(2,2))');
		const b = STBox.fromText('STBOX X((1,3),(2,4))');
		assert.equal(a.below(b), true);
		assert.equal(b.above(a), true);
		a.free();
		b.free();
	});

	it('isBefore / isAfter on T axis', () => {
		const a = STBox.fromText('STBOX T([2019-09-01,2019-09-02])');
		const b = STBox.fromText('STBOX T([2019-09-03,2019-09-04])');
		assert.equal(a.before(b), true);
		assert.equal(b.after(a), true);
		a.free();
		b.free();
	});

	it('isFront / isBehind on Z axis', () => {
		const a = STBox.fromText('STBOX Z((1,1,1),(2,2,2))');
		const b = STBox.fromText('STBOX Z((1,1,3),(2,2,4))');
		assert.equal(a.front(b), true);
		assert.equal(b.back(a), true);
		a.free();
		b.free();
	});
});

describe('STBox - Distance', () => {
	it('distance is 0 for overlapping boxes', () => {
		const a = STBox.fromText('STBOX X((1,1),(3,3))');
		const b = STBox.fromText('STBOX X((2,2),(4,4))');
		assert.equal(a.nad(b), 0);
		a.free();
		b.free();
	});

	it('distance is positive for disjoint boxes', () => {
		const a = STBox.fromText('STBOX X((1,1),(2,2))');
		const b = STBox.fromText('STBOX X((5,5),(6,6))');
		assert.ok(a.nad(b)! > 0);
		a.free();
		b.free();
	});
});

describe('STBox - Set operations', () => {
	it('intersection of overlapping boxes is non-null', () => {
		const a = STBox.fromText('STBOX X((1,1),(3,3))');
		const b = STBox.fromText('STBOX X((2,2),(4,4))');
		const r = a.intersection(b);
		assert.ok(r !== null);
		r!.free();
		a.free();
		b.free();
	});

	it('intersection of disjoint boxes is null', () => {
		const a = STBox.fromText('STBOX X((1,1),(2,2))');
		const b = STBox.fromText('STBOX X((5,5),(6,6))');
		assert.equal(a.intersection(b), null);
		a.free();
		b.free();
	});

	it('union of adjacent boxes covers both', () => {
		const a = STBox.fromText('STBOX X((1,1),(2,2))');
		const b = STBox.fromText('STBOX X((2,2),(3,3))');
		const r = a.union(b, false);
		assert.equal(r.xMin(), 1);
		assert.equal(r.xMax(), 3);
		r.free();
		a.free();
		b.free();
	});
});

describe('STBox - Comparisons', () => {
	it('eq: same box is equal', () => {
		const a = STBox.fromText(WKT_X);
		const b = STBox.fromText(WKT_X);
		assert.equal(a.eq(b), true);
		assert.equal(a.ne(b), false);
		a.free();
		b.free();
	});

	it('lt / gt ordering', () => {
		const a = STBox.fromText('STBOX X((1,1),(2,2))');
		const b = STBox.fromText('STBOX X((3,3),(4,4))');
		assert.equal(a.lt(b), true);
		assert.equal(b.gt(a), true);
		a.free();
		b.free();
	});

	it('cmp returns -1 / 0 / 1', () => {
		const a = STBox.fromText('STBOX X((1,1),(2,2))');
		const b = STBox.fromText('STBOX X((3,3),(4,4))');
		const c = STBox.fromText('STBOX X((1,1),(2,2))');
		assert.equal(a.cmp(b), -1);
		assert.equal(b.cmp(a), 1);
		assert.equal(a.cmp(c), 0);
		a.free();
		b.free();
		c.free();
	});
});
