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
import { TsTzSet, TsTzSpan, TsTzSpanSet, TFloat, TBool, TInt, TFloatInst, TFloatSeq, TFloatSeqSet, TNumber } from '../../../../core/objects/objects.generated.js';

const T0 = '2000-01-01 00:00:00+00';
const T1 = '2000-01-01 00:01:00+00'; // +1 min
const T2 = '2000-01-01 00:02:00+00'; // +2 min
const T3 = '2000-01-01 00:03:00+00'; // +3 min

before(async () => {
	await initMeos();
});

describe('TFloat - Instant', () => {
	it('fromString returns a non-zero inner pointer', () => {
		const t = TFloat.fromText(`1.5@${T0}`);
		assert.ok(t.ptr !== 0);
		t.free();
	});

	it('toString round-trips WKT', () => {
		const t = TFloat.fromText(`1.5@${T0}`);
		assert.equal(t.toString(), `1.5@${T0}`);
		t.free();
	});

	it('startValue / endValue', () => {
		const t = TFloat.fromText(`2.5@${T0}`);
		assert.equal(t.startValue(), 2.5);
		assert.equal(t.endValue(), 2.5);
		t.free();
	});

	it('interpolation = None', () => {
		const t = TFloat.fromText(`1.5@${T0}`);
		assert.equal(t.interp(), 'None');
		t.free();
	});

	it('fromInstant returns a non-zero pointer', () => {
		const t = TFloatInst.make(1.5, 60_000_000n);
		assert.ok(t.ptr !== 0);
		t.free();
	});
});

describe('TFloat - Linear sequence', () => {
	let seq: TFloat;

	before(() => {
		seq = TFloat.fromText(`[1.5@${T1}, 4.0@${T2}, 3.5@${T3}]`);
	});

	it('inner pointer is non-zero', () => {
		assert.ok(seq.ptr !== 0);
	});

	it('interpolation = Linear', () => {
		assert.equal(seq.interp(), 'Linear');
	});

	it('numInstants = 3', () => {
		assert.equal(seq.numInstants(), 3);
	});

	it('numTimestamps = 3', () => {
		assert.equal(seq.numTimestamps(), 3);
	});

	it('startValue = 1.5', () => {
		assert.equal(seq.startValue(), 1.5);
	});

	it('endValue = 3.5', () => {
		assert.equal(seq.endValue(), 3.5);
	});

	it('minValue = 1.5', () => {
		assert.equal(seq.minValue(), 1.5);
	});

	it('maxValue = 4.0', () => {
		assert.equal(seq.maxValue(), 4.0);
	});

	it('toString round-trips WKT', () => {
		assert.equal(seq.toString(), `[1.5@${T1}, 4@${T2}, 3.5@${T3}]`);
	});

	it('startInstant returns non-zero pointer', () => {
		assert.ok(seq.startInstant().ptr !== 0);
	});

	it('endInstant returns non-zero pointer', () => {
		assert.ok(seq.endInstant().ptr !== 0);
	});
});

describe('TFloat - Discrete sequence', () => {
	it('interpolation = Discrete', () => {
		const t = TFloat.fromText(`{1.5@${T1}, 2.5@${T2}}`);
		assert.equal(t.interp(), 'Discrete');
		assert.equal(t.numInstants(), 2);
		assert.equal(t.startValue(), 1.5);
		assert.equal(t.endValue(), 2.5);
		t.free();
	});
});

describe('TFloat - Step sequence', () => {
	it('interpolation = Stepwise', () => {
		const t = TFloat.fromText(`Interp=Step;[1.5@${T1}, 2.5@${T2}]`);
		assert.equal(t.interp(), 'Step');
		assert.equal(t.numInstants(), 2);
		t.free();
	});
});

describe('TFloat - Arithmetic', () => {
	let t: TFloat;

	before(() => {
		t = TFloat.fromText(`{1.5@${T1}, 2.5@${T2}, 3.5@${T3}}`);
	});

	it('add(10.0) shifts all values by 10', () => {
		const r = t.tAdd(10.0)!;
		assert.equal(r!.startValue(), 11.5);
		assert.equal(r!.endValue(), 13.5);
		r!.free();
	});

	it('sub(1.0) shifts all values by -1', () => {
		const r = t.tSub(1.0);
		assert.equal(r!.startValue(), 0.5);
		assert.equal(r!.endValue(), 2.5);
		r!.free();
	});

	it('mult(2.0) multiplies all values', () => {
		const r = t.tMul(2.0);
		assert.equal(r!.startValue(), 3.0);
		assert.equal(r!.endValue(), 7.0);
		r!.free();
	});

	it('div(2.0) divides all values', () => {
		const r = t.tDiv(2.0);
		assert.equal(r!.startValue(), 0.75);
		assert.equal(r!.endValue(), 1.75);
		r!.free();
	});
});

describe('TFloat - Restrictions', () => {
	let t: TFloat;

	before(() => {
		t = TFloat.fromText(`{1.5@${T1}, 2.5@${T2}, 1.5@${T3}}`);
	});

	it('at(1.5) keeps only instants with value 1.5', () => {
		const r = t.atValue(1.5);
		assert.equal(r!.toString(), `{1.5@${T1}, 1.5@${T3}}`);
		r!.free();
	});

	it('minus(1.5) keeps only instants with value != 1.5', () => {
		const r = t.minusValue(1.5);
		assert.equal(r!.toString(), `{2.5@${T2}}`);
		r!.free();
	});
});

describe('TFloat - Ever / always', () => {
	let t: TFloat;

	before(() => {
		t = TFloat.fromText(`{1.5@${T1}, 2.5@${T2}, 3.5@${T3}}`);
	});

	it('eEqual(2.5) = true', () => assert.equal(t.eEqual(2.5), 1));
	it('eEqual(9.0) = false', () => assert.equal(t.eEqual(9.0), 0));
	it('aEqual(2.5) = false', () => assert.equal(t.aEqual(2.5), 0));
	it('eLessThan(3.5) = true', () => assert.equal(t.eLessThan(3.5), 1));
	it('eGreaterThan(1.5) = true', () => assert.equal(t.eGreaterThan(1.5), 1));
	it('aLessThan(4.0) = true', () => assert.equal(t.aLessThan(4.0), 1));
	it('aGreaterEqual(1.5) = true', () => assert.equal(t.aGreaterEqual(1.5), 1));
	it('eNotEqual(5.0) = true', () => assert.equal(t.eNotEqual(5.0), 1));
	it('aNotEqual(9.0) = true', () => assert.equal(t.aNotEqual(9.0), 1));
});

describe('TFloat - Readable names of the comparisons', () => {
	let t: TFloat;

	before(() => {
		t = TFloat.fromText(`{1.5@${T1}, 2.5@${T2}, 3.5@${T3}}`);
	});

	it('everEqual answers as eEqual', () => assert.equal(t.everEqual(2.5), t.eEqual(2.5)));
	it('everLessThan(3.5) = true', () => assert.equal(t.everLessThan(3.5), 1));
	it('alwaysLessThan answers as aLessThan', () => assert.equal(t.alwaysLessThan(4.0), t.aLessThan(4.0)));
	it('alwaysLessThan(2.0) = false', () => assert.equal(t.alwaysLessThan(2.0), 0));

	it('temporalLessThan(3.5) answers as tLessThan', () => {
		const r = t.temporalLessThan(3.5) as TBool;
		const s = t.tLessThan(3.5) as TBool;
		assert.equal(r.toString(), s.toString());
		r.free();
		s.free();
	});
});

describe('TFloat - Temporal comparisons', () => {
	let t: TFloat;

	before(() => {
		t = TFloat.fromText(`{1.5@${T1}, 2.5@${T2}, 3.5@${T3}}`);
	});

	it('temporalEq(2.5) returns a TBool', () => {
		const r = t.tEqual(2.5);
		assert.ok(r instanceof TBool);
		assert.ok(r.ptr !== 0);
		assert.equal(r.startValue(), false);
		r.free();
	});

	it('temporalLt(3.5) returns a TBool (T1 and T2 are < 3.5)', () => {
		const r = t.tLessThan(3.5) as TBool;
		assert.ok(r.ptr !== 0);
		assert.equal(r.startValue(), true);
		r!.free();
	});

	it('temporalGe(2.5) returns a TBool', () => {
		const r = t.tGreaterEqual(2.5) as TBool;
		assert.ok(r.ptr !== 0);
		assert.equal(r.endValue(), true);
		r!.free();
	});
});

describe('TFloat - toTInt', () => {
	it('toTInt truncates each value to integer', () => {
		const t = TFloat.fromText(`{1.5@${T1}, 2.9@${T2}}`);
		const ti = t.toTint();
		assert.ok(ti instanceof TInt);
		assert.equal(ti.startValue(), 1);
		assert.equal(ti.endValue(), 2);
		t.free();
		ti.free();
	});
});

describe('TFloat - Copy', () => {
	it('copy() produces a distinct pointer with identical WKT', () => {
		const t = TFloat.fromText(`1.5@${T0}`);
		const cpy = t.copy();
		assert.ok(cpy.ptr !== 0);
		assert.notEqual(cpy.ptr, t.ptr);
		assert.equal(cpy.toString(), t.toString());
		t.free();
		cpy.free();
	});
});

describe('TFloat - Timestamps & duration', () => {
	let t: TFloat;

	before(() => {
		t = TFloat.fromText(`[1.5@${T1}, 3.5@${T3}]`);
	});

	it('startTimestamp < endTimestamp', () => {
		const ts0 = t.startTimestamptz();
		const ts1 = t.endTimestamptz();
		assert.ok(ts1 > ts0, `expected end (${ts1}) > start (${ts0})`);
	});

	it('durationMs returns a number', () => {
		assert.equal(typeof t.duration().time, 'bigint');
	});
});

describe('TFloat - valueN', () => {
	it('valueN(1) returns value at first instant', () => {
		const t = TFloat.fromText(`{1.5@${T1}, 2.5@${T2}, 3.5@${T3}}`);
		assert.equal(t.valueN(1), 1.5);
		t.free();
	});

	it('valueN(3) returns value at third instant', () => {
		const t = TFloat.fromText(`{1.5@${T1}, 2.5@${T2}, 3.5@${T3}}`);
		assert.equal(t.valueN(3), 3.5);
		t.free();
	});
});

describe('TFloat - valueAtTimestamp', () => {
	it('returns value at an exact instant timestamp', () => {
		// T1 = 2000-01-01 00:01:00+00 = 60_000_000 µs
		const t = TFloat.fromText(`{3.14@${T1}}`);
		const v = t.valueAtTimestamptz(60_000_000n, true);
		assert.ok(v !== null && Math.abs(v - 3.14) < 1e-9);
		t.free();
	});

	it('returns null for a timestamp outside the temporal domain', () => {
		const t = TFloat.fromText(`{1.5@${T1}}`);
		const v = t.valueAtTimestamptz(0n, true); // before T1
		assert.equal(v, null);
		t.free();
	});
});

describe('TFloat - Math functions', () => {
	it('ceil() rounds each value up', () => {
		const t = TFloat.fromText(`{1.2@${T1}, 2.9@${T2}}`);
		const r = t.ceil();
		assert.equal(r.startValue(), 2.0);
		assert.equal(r.endValue(), 3.0);
		t.free();
		r.free();
	});

	it('floor() rounds each value down', () => {
		const t = TFloat.fromText(`{1.7@${T1}, 2.1@${T2}}`);
		const r = t.floor();
		assert.equal(r.startValue(), 1.0);
		assert.equal(r.endValue(), 2.0);
		t.free();
		r.free();
	});

	it('exp() applies e^x to each value: e^0 = 1', () => {
		const t = TFloat.fromText(`{0.0@${T1}}`);
		const r = t.exp();
		assert.ok(Math.abs(r.startValue() - 1.0) < 1e-9);
		t.free();
		r.free();
	});

	it('ln() applies ln(x) to each value: ln(1) = 0', () => {
		const t = TFloat.fromText(`{1.0@${T1}}`);
		const r = t.ln();
		assert.ok(Math.abs(r.startValue() - 0.0) < 1e-9);
		t.free();
		r.free();
	});

	it('log10() applies log10(x): log10(10) = 1', () => {
		const t = TFloat.fromText(`{10.0@${T1}}`);
		const r = t.log10();
		assert.ok(Math.abs(r.startValue() - 1.0) < 1e-9);
		t.free();
		r.free();
	});

	it('degrees() converts radians to degrees: π → 180', () => {
		const t = TFloat.fromText(`{${Math.PI}@${T1}}`);
		const r = t.degrees();
		assert.ok(Math.abs(r.startValue() - 180.0) < 1e-6);
		t.free();
		r.free();
	});

	it('radians() converts degrees to radians: 180 → π', () => {
		const t = TFloat.fromText(`{180.0@${T1}}`);
		const r = t.radians();
		assert.ok(Math.abs(r.startValue() - Math.PI) < 1e-9);
		t.free();
		r.free();
	});
});

describe('TFloat - shiftValue / scaleValue / shiftScaleValue', () => {
	it('shiftValue(10.0) adds 10 to every value', () => {
		const t = TFloat.fromText(`{1.5@${T1}, 2.5@${T2}}`);
		const r = t.shiftValue(10.0);
		assert.ok(Math.abs(r.startValue() - 11.5) < 1e-9);
		assert.ok(Math.abs(r.endValue() - 12.5) < 1e-9);
		t.free();
		r.free();
	});

	it('scaleValue(4.0): scales the value range to width 4', () => {
		const t = TFloat.fromText(`{0.0@${T1}, 2.0@${T2}, 4.0@${T3}}`);
		const r = t.scaleValue(4.0);
		assert.ok(Math.abs(r.minValue() - 0.0) < 1e-9);
		assert.ok(Math.abs(r.maxValue() - 4.0) < 1e-9);
		t.free();
		r.free();
	});

	it('shiftScaleValue(10.0, 6.0): shifts by 10 and scales to width 6', () => {
		const t = TFloat.fromText(`{0.0@${T1}, 2.0@${T2}, 4.0@${T3}}`);
		const r = t.shiftScaleValue(10.0, 6.0);
		assert.ok(Math.abs(r.minValue() - 10.0) < 1e-9);
		assert.ok(Math.abs(r.maxValue() - 16.0) < 1e-9);
		t.free();
		r.free();
	});
});

// ─── TNumber methods (TFloat-specific hooks) ────────────────────────────────

describe('TNumber on TFloat - a number on the left of + - * /', () => {
	it('10 + t through t.tAdd(10.0)', () => {
		const t = TFloat.fromText(`{2.0@${T1}, 3.0@${T2}}`);
		const r = t.tAdd(10.0)!;
		assert.ok(Math.abs(r.startValue() - 12.0) < 1e-9);
		t.free(); r.free();
	});

	it('10 - t through TFloat.tSub(10.0, t)', () => {
		const t = TFloat.fromText(`{2.0@${T1}, 3.0@${T2}}`);
		const r = TFloat.tSub(10.0, t) as TFloat;
		assert.ok(Math.abs(r.startValue() - 8.0) < 1e-9);
		t.free(); r.free();
	});

	it('3 * t through t.tMul(3.0)', () => {
		const t = TFloat.fromText(`{2.0@${T1}, 4.0@${T2}}`);
		const r = t.tMul(3.0)!;
		assert.ok(Math.abs(r.startValue() - 6.0) < 1e-9);
		t.free(); r.free();
	});

	it('12 / t through TFloat.tDiv(12.0, t)', () => {
		const t = TFloat.fromText(`{3.0@${T1}, 4.0@${T2}}`);
		const r = TFloat.tDiv(12.0, t) as TFloat;
		assert.ok(Math.abs(r.startValue() - 4.0) < 1e-9);
		t.free(); r.free();
	});
});

describe('TNumber on TFloat - abs / deltaValue / integral / avgValue', () => {
	it('abs of negative values', () => {
		const t = TFloat.fromText(`{-2.5@${T1}, 3.5@${T2}}`);
		const r = t.abs();
		assert.ok(Math.abs(r.startValue() - 2.5) < 1e-9);
		t.free(); r.free();
	});

	it('deltaValue returns non-zero pointer', () => {
		const t = TFloat.fromText(`{1.0@${T1}, 4.0@${T2}, 9.0@${T3}}`);
		const r = t.deltaValue();
		assert.ok(r!.ptr !== 0);
		t.free(); r!.free();
	});

	it('integral returns a number', () => {
		const t = TFloat.fromText(`[1.0@${T1}, 3.0@${T3}]`);
		assert.equal(typeof t.integral(), 'number');
		t.free();
	});

	it('avgValue returns a number', () => {
		const t = TFloat.fromText(`{1.0@${T1}, 3.0@${T2}}`);
		assert.equal(typeof t.avgValue(), 'number');
		t.free();
	});
});

describe('TNumber on TFloat - distanceScalar / nad', () => {
	it('distanceScalar returns non-zero pointer', () => {
		const t = TFloat.fromText(`{1.0@${T1}, 5.0@${T2}}`);
		const r = t.tDistance(3.0)!;
		assert.ok(r.ptr !== 0);
		t.free(); r.free();
	});

	it('nad to scalar returns a number', () => {
		const t = TFloat.fromText(`{1.0@${T1}, 5.0@${T2}}`);
		assert.equal(typeof t.nad(10.0), 'number');
		t.free();
	});
});

describe('TFloat - fromBaseTemporal / fromBaseTime', () => {
	it('fromBaseTemporal creates TFloat with same domain', () => {
		const domain = TFloat.fromText(`{1.0@${T1}, 2.0@${T2}}`);
		const r = TFloat.fromBaseTemp(3.14, domain);
		assert.ok(r.ptr !== 0);
		assert.equal(r.numInstants(), 2);
		domain.free(); r.free();
	});

	it('fromBaseTime with tstzspan (linear) creates a sequence', () => {
		const span = TsTzSpan.fromText(`[${T1}, ${T3}]`);
		const r = TFloatSeq.fromBaseTstzspan(2.5, span, 'Linear');
		assert.ok(r.ptr !== 0);
		span.free(); r.free();
	});

	it('fromBaseTime with tstzset creates a discrete sequence', () => {
		const set = TsTzSet.fromText(`{${T1}, ${T2}, ${T3}}`);
		const r = TFloatSeq.fromBaseTstzset(3.14, set);
		assert.ok(r.ptr !== 0);
		assert.equal(r.numInstants(), 3);
		set.free(); r.free();
	});

	it('fromBaseTime with tstzspanset creates a sequence set', () => {
		const ss = TsTzSpanSet.fromText(`{[${T1}, ${T2}], [${T3}, ${T3}]}`);
		const r = TFloatSeqSet.fromBaseTstzspanset(2.5, ss, 'Linear');
		assert.ok(r.ptr !== 0);
		ss.free(); r.free();
	});
});

describe('TFloat - WKB', () => {
	it('fromHexWKB round-trips through asHexWKB', () => {
		const t1 = TFloat.fromText(`[1.5@${T0}, 2.25@${T1}, 0.125@${T2}]`);
		const hex = t1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const t2 = TFloat.fromHexWKB(hex);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(), hex);
		t1.free();
		t2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const t1 = TFloat.fromText(`[1.5@${T0}, 2.25@${T1}, 0.125@${T2}]`);
		const wkb = t1.asBinary();
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), t1.asHexWKB());
		const t2 = (TFloat.fromBinary(wkb) as TFloat);
		assert.equal(t2.toString(), t1.toString());
		t1.free();
		t2.free();
	});

	it('asHexWKB writes the byte order its variant names', () => {
		const t1 = TFloat.fromText(`[1.5@${T0}, 2.25@${T1}, 0.125@${T2}]`);
		const ndr = t1.asHexWKB(0x08);
		const xdr = t1.asHexWKB(0x10);
		assert.equal(ndr.slice(0, 2), '01');
		assert.equal(xdr.slice(0, 2), '00');
		const t2 = TFloat.fromHexWKB(xdr);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(0x08), ndr);
		t1.free();
		t2.free();
	});

	it('fromHexWKB and fromBinary refuse the WKB of another temporal type', () => {
		const o = TInt.fromText(`[1@${T0}, 2@${T1}]`);
		assert.throws(() => TFloat.fromHexWKB(o.asHexWKB()), TypeError);
		assert.throws(() => (TFloat.fromBinary(o.asBinary()) as TFloat), TypeError);
		o.free();
	});
});
