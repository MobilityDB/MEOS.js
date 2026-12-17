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
import { Geo, Geography, TGeogPoint, TGeogPointInst, TGeogPointSeq, TGeogPointSeqSet, TGeomPoint, TSequence, TSequenceSet, TFloat, wrapTemporal } from '../../../../core/objects/objects.generated.js';

const T0 = '2001-01-01 00:00:00+00';
const T1 = '2001-01-02 00:00:00+00';
const T2 = '2001-01-03 00:00:00+00';
const T3 = '2001-01-04 00:00:00+00';

// Paris and Berlin approximate coordinates (lon/lat, SRID 4326)
const PARIS = 'POINT(2.35 48.85)';
const BERLIN = 'POINT(13.40 52.52)';

const INST_WKT = `${PARIS}@${T0}`;

// A geography read from its WKT, as MEOS geog_from_ewkt reads it
const geog = (wkt: string): Geo => Geography.fromEWKT(wkt);

// The temporal geography point instant of a geography and a timestamp, MEOS
// tpointinst_make, which the object model assigns no class
function pointInst(wkt: string, t: TimestampTz): TGeogPointInst {
	using g = geog(wkt);
	return wrapTemporal(tpointinst_make(g.ptr, t)) as TGeogPointInst;
}
const SEQ_WKT = `[${PARIS}@${T0}, ${BERLIN}@${T1}]`;
const SS_WKT = `{[${PARIS}@${T0}, ${BERLIN}@${T1}],[POINT(0 0)@${T2}, POINT(1 1)@${T3}]}`;

before(async () => {
	await initMeos();
});

describe('TGeogPoint - Construction', () => {
	it('fromString instant round-trips', () => {
		const t = TGeogPoint.fromText(INST_WKT);
		assert.ok(t.ptr !== 0);
		assert.ok(t.toString().includes('POINT'));
		t.free();
	});

	it('fromString sequence round-trips', () => {
		const t = TGeogPoint.fromText(SEQ_WKT);
		assert.ok(t.ptr !== 0);
		t.free();
	});

	it('fromString sequence set round-trips', () => {
		const t = TGeogPoint.fromText(SS_WKT);
		assert.ok(t.ptr !== 0);
		t.free();
	});

	it('fromInstant creates a non-zero pointer', () => {
		const t = pointInst(PARIS, 60_000_000n);
		assert.ok(t.ptr !== 0);
		t.free();
	});

	it('copy produces a distinct object', () => {
		const t = TGeogPoint.fromText(SEQ_WKT);
		const c = t.copy();
		assert.notEqual(t.ptr, c.ptr);
		assert.ok(c.ptr !== 0);
		t.free();
		c.free();
	});
});

describe('TGeogPoint - Subtypes', () => {
	it('TGeogPointInst.fromValue creates instant', () => {
		const inst = pointInst(PARIS, 0n);
		assert.ok(inst.ptr !== 0);
		assert.ok(inst.startValue().toString().startsWith('POINT'));
		inst.free();
	});

	it('TGeogPointSeq.fromInstants creates sequence', () => {
		const i1 = pointInst(PARIS, 0n);
		const i2 = pointInst(BERLIN, 86_400_000_000n);
		const seq = (TSequence.make([i1, i2], true, true, 'Linear', true) as TGeogPointSeq);
		assert.ok(seq.ptr !== 0);
		assert.equal(seq.numInstants(), 2);
		i1.free();
		i2.free();
		seq.free();
	});

	it('TGeogPointSeqSet.fromSequences creates sequence set', () => {
		const s1 = TGeogPoint.fromText(`[${PARIS}@${T0}, ${BERLIN}@${T1}]`);
		const s2 = TGeogPoint.fromText(`[POINT(0 0)@${T2}, POINT(1 1)@${T3}]`);
		const ss = (TSequenceSet.make([s1, s2], true) as TGeogPointSeqSet);
		assert.ok(ss.ptr !== 0);
		s1.free();
		s2.free();
		ss.free();
	});
});

describe('TGeogPoint - Accessors', () => {
	it('startValue / endValue return WKT strings', () => {
		const t = TGeogPoint.fromText(SEQ_WKT);
		assert.ok(t.startValue().toString().startsWith('POINT'));
		assert.ok(t.endValue().toString().startsWith('POINT'));
		t.free();
	});

	it('interpolation is Linear for sequences', () => {
		const t = TGeogPoint.fromText(SEQ_WKT);
		assert.equal(t.interp(), 'Linear');
		t.free();
	});

	it('numInstants returns 2', () => {
		const t = TGeogPoint.fromText(SEQ_WKT);
		assert.equal(t.numInstants(), 2);
		t.free();
	});

	it('valueN returns a WKT string for index 0', () => {
		const t = TGeogPoint.fromText(INST_WKT);
		const v = t.valueN(1);
		assert.ok(v !== null);
		assert.ok(v!.toString().startsWith('POINT'));
		t.free();
	});

	it('valueN returns null for out-of-range index', () => {
		const t = TGeogPoint.fromText(INST_WKT);
		assert.equal(t.valueN(99), null);
		t.free();
	});
});

describe('TGeogPoint - Output', () => {
	it('asText returns WKT string', () => {
		const t = TGeogPoint.fromText(INST_WKT);
		assert.ok(t.asText().includes('POINT'));
		t.free();
	});

	it('asHexWKB returns non-empty string', () => {
		const t = TGeogPoint.fromText(INST_WKT);
		const hex = t.asHexWKB();
		assert.ok(hex.length > 0);
		t.free();
	});
});

describe('TGeogPoint - Spatial transformations', () => {
	it('toSTBox returns non-zero Ptr', () => {
		const t = TGeogPoint.fromText(SEQ_WKT);
		const box = t.toStbox();
		assert.ok(box.ptr !== 0);
		box.free();
		t.free();
	});
});

describe('TGeogPoint - Movement analysis', () => {
	it('trajectory returns a WKT string', () => {
		const t = TGeogPoint.fromText(SEQ_WKT);
		const traj = t.trajectory();
		assert.ok(traj.toString().startsWith('LINESTRING') || traj.toString().startsWith('POINT'));
		t.free();
	});

	it('length is positive (geodetic metres)', () => {
		const t = TGeogPoint.fromText(SEQ_WKT);
		const l = t.length(true);
		assert.ok(l !== null && l > 0, `Expected positive length, got ${l}`);
		t.free();
	});

	it('getX / getY return non-zero Ptrs', () => {
		const t = TGeogPoint.fromText(SEQ_WKT);
		const x = t.getX();
		const y = t.getY();
		assert.ok(x.ptr !== 0);
		assert.ok(y.ptr !== 0);
		x.free();
		y.free();
		t.free();
	});

	it('isSimple returns true for non-self-intersecting sequence', () => {
		const t = TGeogPoint.fromText(SEQ_WKT);
		assert.equal(t.isSimple(), true);
		t.free();
	});
});

describe('TGeogPoint - Distance', () => {
	it('nad returns a positive distance between Paris and Berlin', () => {
		const t = TGeogPoint.fromText(INST_WKT);
		using b = geog(BERLIN);
		const d = t.nad(b, true);
		assert.ok(d !== null && d > 0, `Expected positive NAD, got ${d}`);
		t.free();
	});

	it('nad is 0 when point coincides', () => {
		const t = TGeogPoint.fromText(INST_WKT);
		using p = geog(PARIS);
		assert.equal(t.nad(p, true), 0);
		t.free();
	});

	it('temporalDistance returns non-zero Ptr', () => {
		const t = TGeogPoint.fromText(SEQ_WKT);
		using b = geog(BERLIN);
		const d = t.tDistance(b, true);
		assert.ok(d !== null && d.ptr !== 0);
		d!.free();
		t.free();
	});
});

describe('TGeogPoint - round / hasZ', () => {
	it('round returns a TGeogPoint with rounded coordinates', () => {
		const t = TGeogPoint.fromText(
			'[POINT(2.123456 48.123456)@2001-01-01, POINT(13.123456 52.123456)@2001-01-02]'
		);
		const r = t.round(2);
		assert.ok(r.ptr !== 0);
		assert.ok(r.toString().includes('2.12'));
		t.free();
		r.free();
	});

	it('hasZ returns false for 2D points', () => {
		const t = TGeogPoint.fromText('POINT(2.35 48.85)@2001-01-01');
		using box = t.toStbox();
		assert.equal(box.hasZ(), false);
		t.free();
	});

	it('hasZ returns true for 3D points', () => {
		const t = TGeogPoint.fromText('POINT Z(2.35 48.85 100)@2001-01-01');
		using box = t.toStbox();
		assert.equal(box.hasZ(), true);
		t.free();
	});
});

describe('TGeogPoint - speed / cumulativeLength / angularDifference', () => {
	it('speed returns non-zero TFloat Ptr for a sequence', () => {
		const t = TGeogPoint.fromText(
			'[POINT(2.35 48.85)@2001-01-01, POINT(13.40 52.52)@2001-01-02]'
		);
		const s = t.speed(true);
		assert.ok(s !== null && s.ptr !== 0);
		s!.free();
		t.free();
	});

	it('cumulativeLength returns non-zero TFloat Ptr', () => {
		const t = TGeogPoint.fromText(
			'[POINT(2.35 48.85)@2001-01-01, POINT(13.40 52.52)@2001-01-02, POINT(2.35 48.85)@2001-01-03]'
		);
		const cl = t.cumulativeLength(true);
		assert.ok(cl.ptr !== 0);
		cl.free();
		t.free();
	});

	it('angularDifference returns non-zero TFloat Ptr', () => {
		const t = TGeogPoint.fromText(
			'[POINT(2.35 48.85)@2001-01-01, POINT(13.40 52.52)@2001-01-02, POINT(2.35 48.85)@2001-01-03]'
		);
		const ad = t.angularDifference();
		assert.ok(ad !== null && ad.ptr !== 0);
		ad!.free();
		t.free();
	});
});

describe('TGeogPoint - WKB', () => {
	it('fromHexWKB round-trips through asHexWKB', () => {
		const t1 = TGeogPoint.fromText(SEQ_WKT);
		const hex = t1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const t2 = TGeogPoint.fromHexWKB(hex);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(), hex);
		t1.free();
		t2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const t1 = TGeogPoint.fromText(SEQ_WKT);
		const wkb = t1.asBinary();
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), t1.asHexWKB());
		const t2 = (TGeogPoint.fromBinary(wkb) as TGeogPoint);
		assert.equal(t2.toString(), t1.toString());
		t1.free();
		t2.free();
	});

	it('asHexWKB writes the byte order its variant names', () => {
		const t1 = TGeogPoint.fromText(SEQ_WKT);
		const ndr = t1.asHexWKB(0x08);
		const xdr = t1.asHexWKB(0x10);
		assert.equal(ndr.slice(0, 2), '01');
		assert.equal(xdr.slice(0, 2), '00');
		const t2 = TGeogPoint.fromHexWKB(xdr);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(0x08), ndr);
		t1.free();
		t2.free();
	});

	it('fromHexWKB and fromBinary refuse the WKB of another temporal type', () => {
		const o = TGeomPoint.fromText(SEQ_WKT);
		assert.throws(() => TGeogPoint.fromHexWKB(o.asHexWKB()), TypeError);
		assert.throws(() => (TGeogPoint.fromBinary(o.asBinary()) as TGeogPoint), TypeError);
		o.free();
	});

	it('asHexWKB round-trips without the SRID and asHexEWKB with it', () => {
		const t1 = TGeogPoint.fromText(`SRID=4326;${SEQ_WKT}`);
		assert.equal(t1.SRID(), 4326);
		const hex = t1.asHexWKB();
		const hexe = t1.asHexEWKB();
		// SRID 4326 is E6100000 in little-endian hex: the EWKB writes it, the WKB does not
		assert.ok(hexe.includes('E6100000'));
		assert.ok(!hex.includes('E6100000'));
		const t2 = TGeogPoint.fromHexWKB(hex);
		assert.equal(t2.asText(), t1.asText());
		assert.equal(t2.asHexWKB(), hex);
		const t3 = TGeogPoint.fromHexEWKB(hexe);
		assert.equal(t3.SRID(), 4326);
		assert.equal(t3.asEWKT(), t1.asEWKT());
		assert.equal(t3.asHexEWKB(), hexe);
		t1.free();
		t2.free();
		t3.free();
	});

	it('fromEWKB round-trips through asEWKB', () => {
		const t1 = TGeogPoint.fromText(`SRID=4326;${SEQ_WKT}`);
		const ewkb = t1.asEWKB();
		assert.ok(ewkb instanceof Uint8Array && ewkb.length > 0);
		assert.equal(Buffer.from(ewkb).toString('hex').toUpperCase(), t1.asHexEWKB());
		const t2 = TGeogPoint.fromEWKB(ewkb);
		assert.equal(t2.SRID(), 4326);
		assert.equal(t2.asEWKT(), t1.asEWKT());
		t1.free();
		t2.free();
	});
});
