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
import { tpointinst_make, type TimestampTz } from '../../../../core/functions/functions.generated.js';
import { TGeomPoint, TGeomPointInst, TGeomPointSeq, TGeomPointSeqSet, TGeogPoint, TSequence, TSequenceSet, TFloat, Geo, wrapTemporal } from '../../../../core/objects/objects.generated.js';

const T0 = '2001-01-01 00:00:00+00';
const T1 = '2001-01-02 00:00:00+00';
const T2 = '2001-01-03 00:00:00+00';
const T3 = '2001-01-04 00:00:00+00';

const INST_WKT = `POINT(1 1)@${T0}`;
const SEQ_WKT = `[POINT(0 0)@${T0}, POINT(1 1)@${T1}]`;
const SS_WKT = `{[POINT(0 0)@${T0}, POINT(1 1)@${T1}],[POINT(2 2)@${T2}, POINT(3 3)@${T3}]}`;

// A geometry read from its WKT, with no SRID, as MEOS geo_from_text reads it
const geom = (wkt: string): Geo => Geo.fromText(wkt, 0);

// The temporal point instant of a geometry and a timestamp, MEOS tpointinst_make,
// which the object model assigns no class
function pointInst(wkt: string, t: TimestampTz): TGeomPointInst {
	using g = geom(wkt);
	return wrapTemporal(tpointinst_make(g.ptr, t)) as TGeomPointInst;
}

before(async () => {
	await initMeos();
});

describe('TGeomPoint - Construction', () => {
	it('fromString instant round-trips', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		assert.ok(t.ptr !== 0);
		assert.ok(t.toString().includes('POINT(1 1)'));
		t.free();
	});

	it('fromString sequence round-trips', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		assert.ok(t.ptr !== 0);
		assert.ok(t.toString().includes('POINT(0 0)'));
		t.free();
	});

	it('fromString sequence set round-trips', () => {
		const t = TGeomPoint.fromText(SS_WKT);
		assert.ok(t.ptr !== 0);
		t.free();
	});

	it('fromInstant creates a non-zero pointer', () => {
		const t = pointInst('POINT(1 2)', 60_000_000n);
		assert.ok(t.ptr !== 0);
		t.free();
	});

	it('copy produces equal but distinct object', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		const c = t.copy();
		assert.notEqual(t.ptr, c.ptr);
		assert.ok(c.ptr !== 0);
		t.free();
		c.free();
	});

	it('fromHexWKB round-trips through asHexWKB', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		const hex = t.asHexWKB();
		const r = TGeomPoint.fromHexWKB(hex);
		assert.ok(r.ptr !== 0);
		assert.equal(r.toString(), t.toString());
		t.free();
		r.free();
	});
});

describe('TGeomPoint - Subtypes', () => {
	it('TGeomPointInst.fromValue creates instant', () => {
		const inst = pointInst('POINT(5 5)', 0n);
		assert.ok(inst.ptr !== 0);
		assert.ok(inst.startValue().toString().includes('POINT'));
		inst.free();
	});

	it('TGeomPointSeq.fromInstants creates sequence', () => {
		const i1 = pointInst('POINT(0 0)', 0n);
		const i2 = pointInst('POINT(1 1)', 86_400_000_000n);
		const seq = (TSequence.make([i1, i2], true, true, 'Linear', true) as TGeomPointSeq);
		assert.ok(seq.ptr !== 0);
		assert.equal(seq.numInstants(), 2);
		i1.free();
		i2.free();
		seq.free();
	});

	it('TGeomPointSeqSet.fromSequences creates sequence set', () => {
		const s1 = TGeomPoint.fromText(`[POINT(0 0)@${T0}, POINT(1 1)@${T1}]`);
		const s2 = TGeomPoint.fromText(`[POINT(2 2)@${T2}, POINT(3 3)@${T3}]`);
		const ss = (TSequenceSet.make([s1, s2], true) as TGeomPointSeqSet);
		assert.ok(ss.ptr !== 0);
		s1.free();
		s2.free();
		ss.free();
	});
});

describe('TGeomPoint - Accessors', () => {
	it('startValue / endValue return WKT strings', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		assert.ok(t.startValue().toString().startsWith('POINT'));
		assert.ok(t.endValue().toString().startsWith('POINT'));
		t.free();
	});

	it('interpolation is Linear for sequences', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		assert.equal(t.interp(), 'Linear');
		t.free();
	});

	it('numInstants returns 2 for two-instant sequence', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		assert.equal(t.numInstants(), 2);
		t.free();
	});

	it('valueN returns a WKT string for index 0', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		const v = t.valueN(1);
		assert.ok(v !== null);
		assert.ok(v!.toString().startsWith('POINT'));
		t.free();
	});

	it('valueN returns null for out-of-range index', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		assert.equal(t.valueN(99), null);
		t.free();
	});

	it('srid returns 0 for plain geometry', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		assert.equal(t.SRID(), 0);
		t.free();
	});
});

describe('TGeomPoint - Output', () => {
	it('asText returns WKT string', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		assert.ok(t.asText().includes('POINT'));
		t.free();
	});

	it('asHexWKB returns non-empty string', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		const hex = t.asHexWKB();
		assert.ok(hex.length > 0);
		t.free();
	});

	it('asMFJSON returns JSON-like string', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		const json = t.asMFJSON();
		assert.ok(json.includes('{'));
		t.free();
	});
});

describe('TGeomPoint - Spatial transformations', () => {
	it('setSrid updates the SRID', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		const t2 = t.setSRID(4326);
		assert.equal(t2.SRID(), 4326);
		t.free();
		t2.free();
	});

	it('toSTBox returns non-zero Ptr', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		const box = t.toStbox();
		assert.ok(box.ptr !== 0);
		box.free();
		t.free();
	});
});

describe('TGeomPoint - Movement analysis', () => {
	it('trajectory returns a WKT string', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		const traj = t.trajectory();
		assert.ok(traj.toString().startsWith('LINESTRING') || traj.toString().startsWith('POINT'));
		t.free();
	});

	it('length is positive for a sequence with two different points', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		assert.ok(t.length(true)! > 0);
		t.free();
	});

	it('direction returns a finite number', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		const d = t.direction();
		assert.ok(d !== null && isFinite(d));
		t.free();
	});

	it('getX / getY return non-zero TFloat Ptrs', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		const x = t.getX();
		const y = t.getY();
		assert.ok(x.ptr !== 0);
		assert.ok(y.ptr !== 0);
		x.free();
		y.free();
		t.free();
	});

	it('isSimple returns true for non-self-intersecting sequence', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		assert.equal(t.isSimple(), true);
		t.free();
	});
});

describe('TGeomPoint - Restrictions', () => {
	it('atGeometry restricts to instants inside geometry', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		using zone = geom('POLYGON((-1 -1, 2 -1, 2 2, -1 2, -1 -1))');
		const r = t.atGeometry(zone);
		assert.ok(r !== null);
		r!.free();
		t.free();
	});

	it('atGeometry returns null when outside geometry', () => {
		const t = TGeomPoint.fromText(INST_WKT); // POINT(1 1)
		using zone = geom('POLYGON((10 10, 20 10, 20 20, 10 20, 10 10))');
		const r = t.atGeometry(zone);
		assert.equal(r, null);
		t.free();
	});
});

describe('TGeomPoint - Ever/Always comparisons', () => {
	it('everEq returns true for matching point', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		using p = geom('POINT(1 1)');
		assert.equal(t.eEqual(p), 1);
		t.free();
	});

	it('everEq returns false for non-matching point', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		using p = geom('POINT(9 9)');
		assert.equal(t.eEqual(p), 0);
		t.free();
	});

	it('everIntersects returns true for overlapping geometry', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		using p = geom('POINT(1 1)');
		assert.equal(t.eIntersects(p), 1);
		t.free();
	});
});

describe('TGeomPoint - Distance', () => {
	it('temporalDistance returns non-zero Ptr', () => {
		const t = TGeomPoint.fromText(SEQ_WKT);
		using p = geom('POINT(5 5)');
		const d = t.tDistance(p, true);
		assert.ok(d !== null && d.ptr !== 0);
		d!.free();
		t.free();
	});

	it('nad returns a non-negative distance', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		using p = geom('POINT(4 5)');
		const d = t.nad(p, true);
		assert.ok(d !== null && d >= 0);
		t.free();
	});

	it('nad is 0 when point coincides', () => {
		const t = TGeomPoint.fromText(INST_WKT);
		using p = geom('POINT(1 1)');
		assert.equal(t.nad(p, true), 0);
		t.free();
	});
});

describe('TGeomPoint - round / hasZ', () => {
	it('round returns a TGeomPoint with rounded coordinates', () => {
		const t = TGeomPoint.fromText(
			'[POINT(1.23456 4.56789)@2001-01-01, POINT(2.34567 5.67891)@2001-01-02]'
		);
		const r = t.round(2);
		assert.ok(r.ptr !== 0);
		assert.ok(r.toString().includes('1.23'));
		t.free();
		r.free();
	});

	it('hasZ returns false for 2D points', () => {
		const t = TGeomPoint.fromText('POINT(1 2)@2001-01-01');
		using box = t.toStbox();
		assert.equal(box.hasZ(), false);
		t.free();
	});

	it('hasZ returns true for 3D points', () => {
		const t = TGeomPoint.fromText('POINT Z(1 2 3)@2001-01-01');
		using box = t.toStbox();
		assert.equal(box.hasZ(), true);
		t.free();
	});
});

describe('TGeomPoint - speed / cumulativeLength / angularDifference', () => {
	it('speed returns non-zero TFloat Ptr for a sequence', () => {
		const t = TGeomPoint.fromText('[POINT(0 0)@2001-01-01, POINT(1 1)@2001-01-02]');
		const s = t.speed(true);
		assert.ok(s !== null && s.ptr !== 0);
		s!.free();
		t.free();
	});

	it('cumulativeLength returns non-zero TFloat Ptr', () => {
		const t = TGeomPoint.fromText(
			'[POINT(0 0)@2001-01-01, POINT(1 1)@2001-01-02, POINT(2 0)@2001-01-03]'
		);
		const cl = t.cumulativeLength(true);
		assert.ok(cl.ptr !== 0);
		cl.free();
		t.free();
	});

	it('angularDifference returns non-zero TFloat Ptr', () => {
		const t = TGeomPoint.fromText(
			'[POINT(0 0)@2001-01-01, POINT(1 0)@2001-01-02, POINT(1 1)@2001-01-03]'
		);
		const ad = t.angularDifference();
		assert.ok(ad !== null && ad.ptr !== 0);
		ad!.free();
		t.free();
	});

	it('shiftTime / shiftScaleTime accept interval strings', () => {
		const t = TGeomPoint.fromText(
			'[POINT(0 0)@2020-06-01 08:00:00+00, POINT(1 1)@2020-06-01 09:00:00+00]'
		);
		using shifted = t.shiftTime({ time: 0n, day: 1, month: 0 });
		assert.ok(shifted.toString().includes('2020-06-02 08:00:00'));
		using ss = t.shiftScaleTime({ time: -3_600_000_000n, day: 0, month: 0 }, { time: 1_800_000_000n, day: 0, month: 0 });
		assert.ok(ss.toString().includes('2020-06-01 07:00:00'));
		assert.ok(ss.toString().includes('2020-06-01 07:30:00'));
		t.free();
	});
});

// Builds a linear-interpolation sequence WKT with `n` strictly increasing
// instants, one second apart, starting at 2020-06-01 08:00:00 UTC.
//
// The y coordinate follows a sine zigzag so consecutive segments are never
// collinear-at-constant-speed: otherwise MEOS normalises the redundant
// instants away and collapses the sequence down to its two endpoints, which
// would never exercise the stack.
function bigSequenceWkt(n: number): string {
	const base = Date.UTC(2020, 5, 1, 8, 0, 0);
	const parts: string[] = [];
	for (let i = 0; i < n; i++) {
		const ts = new Date(base + i * 1000).toISOString().replace('T', ' ').replace('.000Z', '+00');
		const x = (i * 0.0001).toFixed(6);
		const y = (Math.sin(i * 0.3) * 0.01).toFixed(6);
		parts.push(`POINT(${x} ${y})@${ts}`);
	}
	return `[${parts.join(', ')}]`;
}

// Regression guard for the wasm stack-overflow limit. On a wasm built with the
// default 64 KB Emscripten stack, MEOS traps with "memory access out of bounds"
// once a temporal exceeds ~2500 instants (the EMULATE_FUNCTION_POINTER_CASTS
// trampolines push extra args per indirect call). The module this suite runs
// against is built with `-s STACK_SIZE=8MB` (Dockerfile), so the precondition
// the guard waited for is supplied and the test walks thousands of instants.
describe('TGeomPoint - large temporal (wasm stack regression)', () => {
	it('walks 8000 instants without a wasm trap', () => {
		const n = 8000;
		const t = TGeomPoint.fromText(bigSequenceWkt(n));
		try {
			// MEOS may normalise away a handful of near-collinear instants, so we
			// don't expect exactly `n` back — only that the temporal stayed far
			// past the old ~2500-instant stack-overflow limit, and that ops that
			// walk every instant through indirect MEOS calls complete without a
			// wasm trap.
			assert.ok(t.numInstants() > 2500, `expected a large temporal, got ${t.numInstants()}`);
			assert.ok(t.length(true)! > 0);
			const v = t.valueAtTimestamp(t.startTimestamptz(), true);
			assert.ok(v !== null && v.toString().includes('POINT'));
			v?.free();
		} finally {
			t.free();
		}
	});
});

describe('TGeomPoint - WKB', () => {
	it('fromHexWKB round-trips through asHexWKB', () => {
		const t1 = TGeomPoint.fromText(SEQ_WKT);
		const hex = t1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const t2 = TGeomPoint.fromHexWKB(hex);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(), hex);
		t1.free();
		t2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const t1 = TGeomPoint.fromText(SEQ_WKT);
		const wkb = t1.asBinary();
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), t1.asHexWKB());
		const t2 = (TGeomPoint.fromBinary(wkb) as TGeomPoint);
		assert.equal(t2.toString(), t1.toString());
		t1.free();
		t2.free();
	});

	it('asHexWKB writes the byte order its variant names', () => {
		const t1 = TGeomPoint.fromText(SEQ_WKT);
		const ndr = t1.asHexWKB(0x08);
		const xdr = t1.asHexWKB(0x10);
		assert.equal(ndr.slice(0, 2), '01');
		assert.equal(xdr.slice(0, 2), '00');
		const t2 = TGeomPoint.fromHexWKB(xdr);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(0x08), ndr);
		t1.free();
		t2.free();
	});

	it('fromHexWKB and fromBinary refuse the WKB of another temporal type', () => {
		const o = TGeogPoint.fromText(SEQ_WKT);
		assert.throws(() => TGeomPoint.fromHexWKB(o.asHexWKB()), TypeError);
		assert.throws(() => (TGeomPoint.fromBinary(o.asBinary()) as TGeomPoint), TypeError);
		o.free();
	});

	it('asHexWKB round-trips without the SRID and asHexEWKB with it', () => {
		const t1 = TGeomPoint.fromText(`SRID=4326;${SEQ_WKT}`);
		assert.equal(t1.SRID(), 4326);
		const hex = t1.asHexWKB();
		const hexe = t1.asHexEWKB();
		// SRID 4326 is E6100000 in little-endian hex: the EWKB writes it, the WKB does not
		assert.ok(hexe.includes('E6100000'));
		assert.ok(!hex.includes('E6100000'));
		const t2 = TGeomPoint.fromHexWKB(hex);
		assert.equal(t2.SRID(), 0);
		assert.equal(t2.asText(), t1.asText());
		assert.equal(t2.asHexWKB(), hex);
		const t3 = TGeomPoint.fromHexEWKB(hexe);
		assert.equal(t3.SRID(), 4326);
		assert.equal(t3.asEWKT(), t1.asEWKT());
		assert.equal(t3.asHexEWKB(), hexe);
		t1.free();
		t2.free();
		t3.free();
	});

	it('fromEWKB round-trips through asEWKB', () => {
		const t1 = TGeomPoint.fromText(`SRID=4326;${SEQ_WKT}`);
		const ewkb = t1.asEWKB();
		assert.ok(ewkb instanceof Uint8Array && ewkb.length > 0);
		assert.equal(Buffer.from(ewkb).toString('hex').toUpperCase(), t1.asHexEWKB());
		const t2 = TGeomPoint.fromEWKB(ewkb);
		assert.equal(t2.SRID(), 4326);
		assert.equal(t2.asEWKT(), t1.asEWKT());
		t1.free();
		t2.free();
	});
});
