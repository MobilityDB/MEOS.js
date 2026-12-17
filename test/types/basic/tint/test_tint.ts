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
import { IntSpan, IntSpanSet, TBox, TsTzSet, TsTzSpan, TsTzSpanSet, TInt, TBool, TFloat, TIntInst, TIntSeq, TIntSeqSet, TNumber } from '../../../../core/objects/objects.generated.js';

const T0 = '2000-01-01 00:00:00+00';
const T1 = '2000-01-01 00:01:00+00'; // +1 min
const T2 = '2000-01-01 00:02:00+00'; // +2 min
const T3 = '2000-01-01 00:03:00+00'; // +3 min

before(async () => {
	await initMeos();
});

describe('TInt - Instant', () => {
	it('fromString returns a non-zero inner pointer', () => {
		const t = TInt.fromText(`1@${T0}`);
		assert.ok(t.ptr !== 0);
		t.free();
	});

	it('toString round-trips WKT', () => {
		const t = TInt.fromText(`42@${T0}`);
		assert.equal(t.toString(), `42@${T0}`);
		t.free();
	});

	it('startValue / endValue', () => {
		const t = TInt.fromText(`7@${T0}`);
		assert.equal(t.startValue(), 7);
		assert.equal(t.endValue(), 7);
		t.free();
	});

	it('fromInstant constructs a TInt instant', () => {
		// T1 = +1 min = 60 000 000 µs
		const t = TIntInst.make(99, 60_000_000n);
		assert.ok(t.ptr !== 0);
		assert.match(t.toString(), /^99@/);
		t.free();
	});
});

describe('TInt - Discrete sequence', () => {
	let seq: TInt;

	before(() => {
		seq = TInt.fromText(`{1@${T1}, 2@${T2}, 3@${T3}}`);
	});

	it('toString round-trips WKT', () => {
		assert.equal(seq.toString(), `{1@${T1}, 2@${T2}, 3@${T3}}`);
	});

	it('startValue = 1, endValue = 3', () => {
		assert.equal(seq.startValue(), 1);
		assert.equal(seq.endValue(), 3);
	});

	it('minValue = 1, maxValue = 3', () => {
		assert.equal(seq.minValue(), 1);
		assert.equal(seq.maxValue(), 3);
	});

	it('numInstants = 3', () => {
		assert.equal(seq.numInstants(), 3);
	});

	it('numTimestamps = 3', () => {
		assert.equal(seq.numTimestamps(), 3);
	});

	it('interpolation = Discrete', () => {
		assert.equal(seq.interp(), 'Discrete');
	});

	it('startInstant WKT starts with "1@"', () => {
		assert.match(seq.startInstant().toString(), /^1@/);
	});

	it('endInstant WKT starts with "3@"', () => {
		assert.match(seq.endInstant().toString(), /^3@/);
	});
});

describe('TInt - Step sequence', () => {
	it('round-trips WKT and interpolation = Stepwise', () => {
		const wkt = `[1@${T1}, 2@${T2}, 3@${T3}]`;
		const t = TInt.fromText(wkt);
		assert.equal(t.toString(), wkt);
		assert.equal(t.interp(), 'Step');
		t.free();
	});
});

describe('TInt - Arithmetic', () => {
	let t: TInt;

	before(() => {
		t = TInt.fromText(`{1@${T1}, 2@${T2}, 3@${T3}}`);
	});

	it('add(10) shifts all values by 10', () => {
		const r = t.tAdd(10)!;
		assert.equal(r!.startValue(), 11);
		assert.equal(r!.endValue(), 13);
		r!.free();
	});

	it('sub(1) shifts all values by -1', () => {
		const r = t.tSub(1);
		assert.equal(r!.startValue(), 0);
		assert.equal(r!.endValue(), 2);
		r!.free();
	});

	it('mult(3) multiplies all values', () => {
		const r = t.tMul(3)!;
		assert.equal(r!.startValue(), 3);
		assert.equal(r!.endValue(), 9);
		r!.free();
	});

	it('div(2) integer-divides all values (1÷2=0, 2÷2=1, 3÷2=1)', () => {
		const r = t.tDiv(2);
		assert.equal(r!.startValue(), 0);
		assert.equal(r!.endValue(), 1);
		r!.free();
	});
});

describe('TInt - Restrictions', () => {
	let t: TInt;

	before(() => {
		t = TInt.fromText(`{1@${T1}, 2@${T2}, 1@${T3}}`);
	});

	it('at(1) keeps only instants with value 1', () => {
		const r = t.atValue(1);
		assert.equal(r!.toString(), `{1@${T1}, 1@${T3}}`);
		r!.free();
	});

	it('minus(1) keeps only instants with value != 1', () => {
		const r = t.minusValue(1);
		assert.equal(r!.toString(), `{2@${T2}}`);
		r!.free();
	});
});

describe('TInt - Ever / always', () => {
	let t: TInt;

	before(() => {
		t = TInt.fromText(`{1@${T1}, 2@${T2}, 3@${T3}}`);
	});

	it('eEqual(2) = true', () => assert.equal(t.eEqual(2), 1));
	it('eEqual(9) = false', () => assert.equal(t.eEqual(9), 0));
	it('aEqual(2) = false', () => assert.equal(t.aEqual(2), 0));
	it('eLessThan(3) = true', () => assert.equal(t.eLessThan(3), 1));
	it('eGreaterThan(1) = true', () => assert.equal(t.eGreaterThan(1), 1));
	it('aLessThan(4) = true', () => assert.equal(t.aLessThan(4), 1));
	it('aGreaterEqual(1) = true', () => assert.equal(t.aGreaterEqual(1), 1));
	it('eNotEqual(5) = true', () => assert.equal(t.eNotEqual(5), 1));
	it('aNotEqual(9) = true', () => assert.equal(t.aNotEqual(9), 1));
});

describe('TInt - Temporal comparisons', () => {
	let t: TInt;

	before(() => {
		t = TInt.fromText(`{1@${T1}, 2@${T2}, 3@${T3}}`);
	});

	it('temporalEq(2) returns a TBool', () => {
		const r = t.tEqual(2);
		assert.ok(r instanceof TBool);
		assert.ok(r.ptr !== 0);
		assert.equal(r.startValue(), false);
		r.free();
	});

	it('temporalLt(3) returns a TBool (T1 and T2 are < 3)', () => {
		const r = t.tLessThan(3) as TBool;
		assert.ok(r.ptr !== 0);
		assert.equal(r.startValue(), true);
		r!.free();
	});

	it('temporalGe(2) returns a TBool (T2 and T3 are >= 2)', () => {
		const r = t.tGreaterEqual(2) as TBool;
		assert.ok(r.ptr !== 0);
		assert.equal(r.endValue(), true);
		r!.free();
	});
});

describe('TInt - Copy', () => {
	it('copy() produces a distinct pointer with identical WKT', () => {
		const t = TInt.fromText(`5@${T0}`);
		const cpy = t.copy();
		assert.ok(cpy.ptr !== 0);
		assert.notEqual(cpy.ptr, t.ptr);
		assert.equal(cpy.toString(), t.toString());
		t.free();
		cpy.free();
	});
});

describe('TInt - Timestamps & duration', () => {
	let t: TInt;

	before(() => {
		t = TInt.fromText(`[1@${T1}, 2@${T2}, 3@${T3}]`);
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

describe('TInt - valueN', () => {
	it('valueN(1) returns value at first instant', () => {
		const t = TInt.fromText(`{1@${T1}, 2@${T2}, 3@${T3}}`);
		assert.equal(t.valueN(1), 1);
		t.free();
	});

	it('valueN(3) returns value at third instant', () => {
		const t = TInt.fromText(`{1@${T1}, 2@${T2}, 3@${T3}}`);
		assert.equal(t.valueN(3), 3);
		t.free();
	});
});

describe('TInt - valueAtTimestamp', () => {
	it('returns value at an exact instant timestamp', () => {
		// T1 = 2000-01-01 00:01:00+00 = 60_000_000 µs
		const t = TInt.fromText(`{42@${T1}}`);
		const v = t.valueAtTimestamptz(60_000_000n, true);
		assert.equal(v, 42);
		t.free();
	});

	it('returns null for a timestamp before the temporal starts', () => {
		const t = TInt.fromText(`{5@${T1}}`);
		const v = t.valueAtTimestamptz(0n, true); // T0 is before T1
		assert.equal(v, null);
		t.free();
	});
});

describe('TInt - shiftValue / scaleValue / shiftScaleValue', () => {
	it('shiftValue(10) adds 10 to every value', () => {
		const t = TInt.fromText(`{1@${T1}, 2@${T2}, 3@${T3}}`);
		const r = t.shiftValue(10);
		assert.equal(r.startValue(), 11);
		assert.equal(r.endValue(), 13);
		t.free();
		r.free();
	});

	it('scaleValue(4): value range is scaled to width 4', () => {
		const t = TInt.fromText(`{0@${T1}, 2@${T2}, 4@${T3}}`);
		const r = t.scaleValue(4);
		assert.equal(r.minValue(), 0);
		assert.equal(r.maxValue(), 4);
		t.free();
		r.free();
	});

	it('shiftScaleValue(10, 6): shifts by 10 and scales to width 6', () => {
		const t = TInt.fromText(`{0@${T1}, 2@${T2}, 4@${T3}}`);
		const r = t.shiftScaleValue(10, 6);
		assert.equal(r.minValue(), 10);
		assert.equal(r.maxValue(), 16);
		t.free();
		r.free();
	});
});

// ─── TNumber methods (tested via TInt) ─────────────────────────────────────

describe('TNumber - integral / avgValue / timeWeightedAverage', () => {
	it('integral returns a number', () => {
		const t = TInt.fromText(`[1@${T1}, 3@${T3}]`);
		assert.equal(typeof t.integral(), 'number');
		t.free();
	});

	it('avgValue returns a number', () => {
		const t = TInt.fromText(`{1@${T1}, 3@${T2}, 5@${T3}}`);
		assert.equal(typeof t.avgValue(), 'number');
		t.free();
	});

	it('timeWeightedAverage returns a number', () => {
		const t = TInt.fromText(`[1@${T1}, 3@${T3}]`);
		assert.equal(typeof t.twAvg(), 'number');
		t.free();
	});
});

describe('TNumber - abs / deltaValue / trend', () => {
	it('abs of negative values returns positive', () => {
		const t = TInt.fromText(`{-2@${T1}, 3@${T2}}`);
		const r = t.abs();
		assert.equal(r.startValue(), 2);
		t.free(); r.free();
	});

	it('deltaValue returns non-zero pointer', () => {
		const t = TInt.fromText(`{1@${T1}, 3@${T2}, 6@${T3}}`);
		const r = t.deltaValue();
		assert.ok(r!.ptr !== 0);
		t.free(); r!.free();
	});

	it('trend on a linear TFloat returns non-zero pointer', () => {
		const t = TFloat.fromText(`[1.0@${T1}, 3.0@${T2}, 6.0@${T3}]`);
		const r = t.trend();
		assert.ok(r!.ptr !== 0);
		t.free(); r!.free();
	});
});

describe('TNumber - toValueSpan / toTBox', () => {
	it('toValueSpan returns a non-zero pointer', () => {
		const t = TInt.fromText(`{1@${T1}, 5@${T2}}`);
		assert.ok(t.toSpan().ptr !== 0);
		t.free();
	});

	it('toTBox returns a non-zero pointer', () => {
		const t = TInt.fromText(`{1@${T1}, 5@${T2}}`);
		assert.ok(t.toTbox().ptr !== 0);
		t.free();
	});
});

describe('TNumber - atSpan / minusSpan', () => {
	it('atSpan restricts to the value range', () => {
		const t = TInt.fromText(`{1@${T1}, 3@${T2}, 5@${T3}}`);
		const span = IntSpan.fromText('[1, 3]');
		const r = t.atSpan(span);
		assert.ok(r!.ptr !== 0);
		t.free(); r!.free(); span.free();
	});

	it('minusSpan excludes the value range', () => {
		const t = TInt.fromText(`{1@${T1}, 3@${T2}, 5@${T3}}`);
		const span = IntSpan.fromText('[1, 3]');
		const r = t.minusSpan(span);
		assert.ok(r!.ptr !== 0);
		t.free(); r!.free(); span.free();
	});
});

describe('TNumber - addTemporal / subTemporal / multTemporal / divTemporal', () => {
	it('addTemporal returns non-zero pointer', () => {
		const a = TInt.fromText(`{1@${T1}, 2@${T2}}`);
		const b = TInt.fromText(`{3@${T1}, 4@${T2}}`);
		const r = a.tAdd(b);
		assert.ok(r!.ptr !== 0);
		a.free(); b.free(); r!.free();
	});

	it('subTemporal returns non-zero pointer', () => {
		const a = TInt.fromText(`{5@${T1}, 6@${T2}}`);
		const b = TInt.fromText(`{1@${T1}, 2@${T2}}`);
		const r = a.tSub(b);
		assert.ok(r!.ptr !== 0);
		a.free(); b.free(); r!.free();
	});

	it('multTemporal returns non-zero pointer', () => {
		const a = TInt.fromText(`{2@${T1}, 3@${T2}}`);
		const b = TInt.fromText(`{4@${T1}, 5@${T2}}`);
		const r = a.tMul(b);
		assert.ok(r!.ptr !== 0);
		a.free(); b.free(); r!.free();
	});

	it('divTemporal returns non-zero pointer', () => {
		const a = TInt.fromText(`{10@${T1}, 20@${T2}}`);
		const b = TInt.fromText(`{2@${T1}, 4@${T2}}`);
		const r = a.tDiv(b);
		assert.ok(r!.ptr !== 0);
		a.free(); b.free(); r!.free();
	});
});

describe('TNumber - a number on the left of + - * /', () => {
	it('10 + t through t.tAdd(10)', () => {
		const t = TInt.fromText(`{2@${T1}, 3@${T2}}`);
		const r = t.tAdd(10)!;
		assert.equal(r.startValue(), 12);
		t.free(); r.free();
	});

	it('10 - t through TInt.tSub(10, t)', () => {
		const t = TInt.fromText(`{2@${T1}, 3@${T2}}`);
		const r = TInt.tSub(10, t) as TInt;
		assert.equal(r.startValue(), 8);
		t.free(); r.free();
	});

	it('3 * t through t.tMul(3)', () => {
		const t = TInt.fromText(`{2@${T1}, 4@${T2}}`);
		const r = t.tMul(3)!;
		assert.equal(r.startValue(), 6);
		t.free(); r.free();
	});

	it('12 / t through TInt.tDiv(12, t)', () => {
		const t = TInt.fromText(`{3@${T1}, 4@${T2}}`);
		const r = TInt.tDiv(12, t) as TInt;
		assert.equal(r.startValue(), 4);
		t.free(); r.free();
	});
});

describe('TNumber - distanceScalar / distanceTemporal / nad', () => {
	it('distanceScalar returns non-zero pointer', () => {
		const t = TInt.fromText(`{1@${T1}, 5@${T2}}`);
		const r = t.tDistance(3)!;
		assert.ok(r.ptr !== 0);
		t.free(); r.free();
	});

	it('distanceTemporal returns non-zero pointer', () => {
		const a = TInt.fromText(`{1@${T1}, 5@${T2}}`);
		const b = TInt.fromText(`{3@${T1}, 7@${T2}}`);
		const r = a.tDistance(b);
		assert.ok(r!.ptr !== 0);
		a.free(); b.free(); r!.free();
	});

	it('nad to scalar returns a number', () => {
		const t = TInt.fromText(`{1@${T1}, 5@${T2}}`);
		assert.equal(typeof t.nad(10), 'number');
		t.free();
	});

	it('nadTemporal returns a number', () => {
		const a = TInt.fromText(`{1@${T1}, 5@${T2}}`);
		const b = TInt.fromText(`{3@${T1}, 7@${T2}}`);
		assert.equal(typeof a.nad(b), 'number');
		a.free(); b.free();
	});
});

describe('TInt - fromBaseTemporal / fromBaseTime', () => {
	it('fromBaseTemporal creates TInt with same domain', () => {
		const domain = TInt.fromText(`{1@${T1}, 2@${T2}}`);
		const r = TInt.fromBaseTemp(42, domain);
		assert.ok(r.ptr !== 0);
		assert.equal(r.numInstants(), 2);
		domain.free(); r.free();
	});

	it('fromBaseTime with tstzspan creates a sequence', () => {
		const span = TsTzSpan.fromText(`[${T1}, ${T3}]`);
		const r = TIntSeq.fromBaseTstzspan(7, span);
		assert.ok(r.ptr !== 0);
		span.free(); r.free();
	});

	it('fromBaseTime with tstzset creates a discrete sequence', () => {
		const set = TsTzSet.fromText(`{${T1}, ${T2}, ${T3}}`);
		const r = TIntSeq.fromBaseTstzset(42, set);
		assert.ok(r.ptr !== 0);
		assert.equal(r.numInstants(), 3);
		set.free(); r.free();
	});

	it('fromBaseTime with tstzspanset creates a sequence set', () => {
		const ss = TsTzSpanSet.fromText(`{[${T1}, ${T2}], [${T3}, ${T3}]}`);
		const r = TIntSeqSet.fromBaseTstzspanset(7, ss);
		assert.ok(r.ptr !== 0);
		ss.free(); r.free();
	});
});

describe('TNumber - atSpanSet / minusSpanSet', () => {
	it('atSpanSet restricts to instants whose value falls in any span', () => {
		const t = TInt.fromText(`{1@${T1}, 3@${T2}, 5@${T3}}`);
		const ss = IntSpanSet.fromText('{[1, 2], [4, 6]}');
		const r = t.atSpanset(ss);
		assert.ok(r!.ptr !== 0);
		t.free(); ss.free(); r!.free();
	});

	it('minusSpanSet excludes instants whose value falls in any span', () => {
		const t = TInt.fromText(`{1@${T1}, 3@${T2}, 5@${T3}}`);
		const ss = IntSpanSet.fromText('{[1, 2], [4, 6]}');
		const r = t.minusSpanset(ss);
		assert.ok(r!.ptr !== 0);
		assert.equal(r!.numInstants(), 1);
		t.free(); ss.free(); r!.free();
	});
});

describe('TNumber - atTBox / minusTBox', () => {
	it('atTBox restricts to instants within the box', () => {
		const t = TInt.fromText(`{1@${T1}, 3@${T2}, 5@${T3}}`);
		const box = TBox.fromInt(3);
		const r = t.atTbox(box);
		assert.ok(r!.ptr !== 0);
		t.free(); box.free(); r!.free();
	});

	it('minusTBox excludes instants within the box', () => {
		const t = TInt.fromText(`{1@${T1}, 3@${T2}, 5@${T3}}`);
		const box = TBox.fromInt(3);
		const r = t.minusTbox(box);
		assert.ok(r!.ptr !== 0);
		assert.equal(r!.numInstants(), 2);
		t.free(); box.free(); r!.free();
	});
});

describe('TNumber - nadTBox', () => {
	it('nadTBox returns a number', () => {
		const t = TInt.fromText(`{1@${T1}, 5@${T2}}`);
		const box = TBox.fromInt(10);
		assert.equal(typeof t.nad(box), 'number');
		t.free(); box.free();
	});
});

describe('TInt - WKB', () => {
	it('fromHexWKB round-trips through asHexWKB', () => {
		const t1 = TInt.fromText(`[1@${T0}, 2@${T1}, 2@${T2}]`);
		const hex = t1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const t2 = TInt.fromHexWKB(hex);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(), hex);
		t1.free();
		t2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const t1 = TInt.fromText(`[1@${T0}, 2@${T1}, 2@${T2}]`);
		const wkb = t1.asBinary();
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), t1.asHexWKB());
		const t2 = (TInt.fromBinary(wkb) as TInt);
		assert.equal(t2.toString(), t1.toString());
		t1.free();
		t2.free();
	});

	it('asHexWKB writes the byte order its variant names', () => {
		const t1 = TInt.fromText(`[1@${T0}, 2@${T1}, 2@${T2}]`);
		const ndr = t1.asHexWKB(0x08);
		const xdr = t1.asHexWKB(0x10);
		assert.equal(ndr.slice(0, 2), '01');
		assert.equal(xdr.slice(0, 2), '00');
		const t2 = TInt.fromHexWKB(xdr);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(0x08), ndr);
		t1.free();
		t2.free();
	});

	it('fromHexWKB and fromBinary refuse the WKB of another temporal type', () => {
		const o = TBool.fromText(`[t@${T0}, f@${T1}]`);
		assert.throws(() => TInt.fromHexWKB(o.asHexWKB()), TypeError);
		assert.throws(() => (TInt.fromBinary(o.asBinary()) as TInt), TypeError);
		o.free();
	});
});
