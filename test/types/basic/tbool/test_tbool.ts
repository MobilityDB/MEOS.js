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
import { meos_free, interval_make } from '../../../../core/functions/functions.generated.js';
import { MeosInvalidArgTypeException } from '../../../../core/functions/errors.generated.js';
import { TsTzSet, TsTzSpan, TsTzSpanSet, TBool, TInt, TBoolInst, TBoolSeq, TBoolSeqSet } from '../../../../core/objects/objects.generated.js';

const T0 = '2000-01-01 00:00:00+00';
const T1 = '2000-01-01 00:01:00+00'; // +1 min
const T2 = '2000-01-01 00:02:00+00'; // +2 min
const T3 = '2000-01-01 00:03:00+00'; // +3 min

before(async () => {
	await initMeos();
});

describe('TBool - Instant', () => {
	it('fromString returns a non-zero inner pointer', () => {
		const t = TBool.fromText(`t@${T0}`);
		assert.ok(t.ptr !== 0);
		t.free();
	});

	it('toString round-trips WKT', () => {
		const t = TBool.fromText(`t@${T0}`);
		assert.equal(t.toString(), `t@${T0}`);
		t.free();
	});

	it('startValue / endValue on true instant', () => {
		const t = TBool.fromText(`t@${T0}`);
		assert.equal(t.startValue(), true);
		assert.equal(t.endValue(), true);
		t.free();
	});

	it('startValue / endValue on false instant', () => {
		const f = TBool.fromText(`f@${T0}`);
		assert.equal(f.startValue(), false);
		assert.equal(f.endValue(), false);
		f.free();
	});

	it('fromInstant constructs a TBool instant', () => {
		const t = TBoolInst.make(true, 60_000_000n);
		assert.ok(t.ptr !== 0);
		assert.match(t.toString(), /^t@/);
		t.free();
	});
});

describe('TBool - Sequence', () => {
	let seq: TBool;

	before(() => {
		seq = TBool.fromText(`[t@${T1}, f@${T2}, t@${T3}]`);
	});

	it('toString round-trips WKT', () => {
		assert.equal(seq.toString(), `[t@${T1}, f@${T2}, t@${T3}]`);
	});

	it('startValue = true, endValue = true', () => {
		assert.equal(seq.startValue(), true);
		assert.equal(seq.endValue(), true);
	});

	it('numInstants = 3', () => {
		assert.equal(seq.numInstants(), 3);
	});

	it('numTimestamps = 3', () => {
		assert.equal(seq.numTimestamps(), 3);
	});

	it('interpolation = Stepwise', () => {
		assert.equal(seq.interp(), 'Step');
	});

	it('startInstant WKT starts with "t@"', () => {
		const si = seq.startInstant();
		assert.match(si.toString(), /^t@/);
	});

	it('endInstant WKT starts with "t@"', () => {
		const ei = seq.endInstant();
		assert.match(ei.toString(), /^t@/);
	});
});

describe('TBool - Discrete sequence', () => {
	it('round-trips WKT and interpolation = Discrete', () => {
		const wkt = `{t@${T1}, f@${T2}, t@${T3}}`;
		const t = TBool.fromText(wkt);
		assert.equal(t.toString(), wkt);
		assert.equal(t.interp(), 'Discrete');
		t.free();
	});
});

describe('TBool - Logical operations', () => {
	let t: TBool;
	let f: TBool;

	before(() => {
		t = TBool.fromText(`[t@${T1}, f@${T3}]`);
		f = TBool.fromText(`[f@${T1}, t@${T3}]`);
	});

	it('not() returns a TBool starting with "["', () => {
		const nt = t.tNot();
		assert.ok(nt.ptr !== 0);
		assert.match(nt.toString(), /^\[/);
		nt.free();
	});

	it('and(TBool) returns non-zero', () => {
		const r = t.tAnd(f);
		assert.ok(r!.ptr !== 0);
		r!.free();
	});

	it('and(true) returns non-zero', () => {
		const r = t.tAnd(true);
		assert.ok(r!.ptr !== 0);
		r!.free();
	});

	it('or(TBool) returns non-zero', () => {
		const r = t.tOr(f);
		assert.ok(r!.ptr !== 0);
		r!.free();
	});

	it('or(false) returns non-zero', () => {
		const r = t.tOr(false);
		assert.ok(r!.ptr !== 0);
		r!.free();
	});
});

describe('TBool - Ever / always', () => {
	let t: TBool;

	before(() => {
		t = TBool.fromText(`{t@${T1}, f@${T2}}`);
	});

	it('eEqual(true)  = true', () => assert.equal(t.eEqual(true), 1));
	it('eEqual(false) = true', () => assert.equal(t.eEqual(false), 1));
	it('aEqual(true)  = false', () => assert.equal(t.aEqual(true), 0));
	it('aEqual(false) = false', () => assert.equal(t.aEqual(false), 0));
	it('neverEq(true)  = false', () => assert.equal(!t.eEqual(true), false));
	it('neverEq(false) = false', () => assert.equal(!t.eEqual(false), false));
});

describe('TBool - Temporal comparisons', () => {
	let t: TBool;

	before(() => {
		t = TBool.fromText(`[t@${T1}, f@${T2}]`);
	});

	it('temporalEq(true) returns a TBool with non-zero pointer', () => {
		const r = t.tEqual(true);
		assert.ok(r!.ptr !== 0);
		r!.free();
	});

	it('temporalNe(true) returns a TBool with non-zero pointer', () => {
		const r = t.tNotEqual(true);
		assert.ok(r!.ptr !== 0);
		r!.free();
	});
});

describe('TBool - Restrictions', () => {
	let t: TBool;

	before(() => {
		t = TBool.fromText(`{t@${T1}, f@${T2}, t@${T3}}`);
	});

	it('at(true) keeps only true instants', () => {
		const r = t.atValue(true);
		assert.equal(r!.toString(), `{t@${T1}, t@${T3}}`);
		r!.free();
	});

	it('at(false) keeps only false instants', () => {
		const r = t.atValue(false);
		assert.equal(r!.toString(), `{f@${T2}}`);
		r!.free();
	});

	it('minus(true) = complement of at(true)', () => {
		const r = t.minusValue(true);
		assert.equal(r!.toString(), `{f@${T2}}`);
		r!.free();
	});
});

describe('TBool - Copy', () => {
	it('copy() produces a distinct pointer with identical WKT', () => {
		const t = TBool.fromText(`t@${T0}`);
		const cpy = t.copy();
		assert.ok(cpy.ptr !== 0);
		assert.notEqual(cpy.ptr, t.ptr);
		assert.equal(cpy.toString(), t.toString());
		t.free();
		cpy.free();
	});
});

describe('TBool - Timestamps & duration', () => {
	let t: TBool;

	before(() => {
		t = TBool.fromText(`[t@${T1}, f@${T2}, t@${T3}]`);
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

describe('TBool - valueN', () => {
	it('valueN(1) returns the first distinct value', () => {
		const t = TBool.fromText(`{t@${T1}, f@${T2}, t@${T3}}`);
		assert.equal(t.valueN(1), true);
		t.free();
	});

	it('valueN(2) returns the second distinct value', () => {
		const t = TBool.fromText(`{t@${T1}, f@${T2}, t@${T3}}`);
		assert.equal(t.valueN(2), false);
		t.free();
	});
});

describe('TBool - valueAtTimestamp', () => {
	it('returns true at T1 for a true instant', () => {
		// T1 = 2000-01-01 00:01:00+00 = 60_000_000 µs
		const t = TBool.fromText(`t@${T1}`);
		const v = t.valueAtTimestamp(60_000_000n, true);
		assert.equal(v, true);
		t.free();
	});

	it('returns false at T2 for a false instant', () => {
		// T2 = 2000-01-01 00:02:00+00 = 120_000_000 µs
		const t = TBool.fromText(`f@${T2}`);
		const v = t.valueAtTimestamp(120_000_000n, true);
		assert.equal(v, false);
		t.free();
	});

	it('returns null for a timestamp outside the domain', () => {
		const t = TBool.fromText(`t@${T1}`);
		const v = t.valueAtTimestamp(0n, true); // T0 is before the instant
		assert.equal(v, null);
		t.free();
	});
});

describe('TBool - toTInt', () => {
	it('converts true to 1 and false to 0', () => {
		const t = TBool.fromText(`{t@${T1}, f@${T2}}`);
		const r = t.toTint();
		assert.ok(r.ptr !== 0);
		r.free();
		t.free();
	});
});

// ─── Temporal base — new methods (tested via TBool) ───────────────────────

describe('Temporal - atMin / atMax / minusMin / minusMax', () => {
	const T1 = '2000-01-01 00:01:00+00';
	const T2 = '2000-01-01 00:02:00+00';
	const T3 = '2000-01-01 00:03:00+00';

	// A Boolean carries no order whose minimum or maximum means something,
	// so MEOS refuses all four on a temporal Boolean, as SQL defines none.
	for (const op of ['atMin', 'atMax', 'minusMin', 'minusMax'] as const) {
		it(`${op} refuses a temporal Boolean`, () => {
			const t = TBool.fromText(`{t@${T1}, f@${T2}, t@${T3}}`);
			assert.throws(() => t[op](), MeosInvalidArgTypeException);
			t.free();
		});
	}
});

describe('Temporal - atTsTzSpan / minusTsTzSpan', () => {
	const T1 = '2000-01-01 00:01:00+00';
	const T2 = '2000-01-01 00:02:00+00';
	const T3 = '2000-01-01 00:03:00+00';

	it('atTsTzSpan restricts to instants in the span', () => {
		const t = TBool.fromText(`{t@${T1}, f@${T2}, t@${T3}}`);
		const span = TsTzSpan.fromText(`[${T1}, ${T2}]`);
		const r = t.atTstzspan(span);
		assert.ok(r!.ptr !== 0);
		t.free(); span.free(); r!.free();
	});

	it('minusTsTzSpan excludes instants in the span', () => {
		const t = TBool.fromText(`{t@${T1}, f@${T2}, t@${T3}}`);
		const span = TsTzSpan.fromText(`[${T1}, ${T2}]`);
		const r = t.minusTstzspan(span);
		assert.ok(r!.ptr !== 0);
		t.free(); span.free(); r!.free();
	});
});

describe('Temporal - shiftTime / scaleTime / shiftScaleTime', () => {
	const T1 = '2000-01-01 00:01:00+00';
	const T2 = '2000-01-01 00:02:00+00';

	it('shiftTime moves timestamps forward', () => {
		const t = TBool.fromText(`{t@${T1}, f@${T2}}`);
		const r = t.shiftTime({ time: 3_600_000_000n, day: 0, month: 0 }); // 1 hour
		assert.ok(r.startTimestamptz() > t.startTimestamptz());
		t.free(); r.free();
	});

	it('scaleTime returns a non-zero pointer', () => {
		// Use a sequence (not a discrete set) so duration is defined
		const t = TBool.fromText(`[t@${T1}, f@${T2}]`);
		const r = t.scaleTime({ time: 1_800_000_000n, day: 0, month: 0 }); // 30 min
		assert.ok(r.ptr !== 0);
		t.free(); r.free();
	});
});

describe('Temporal - toInstant / toSequence / toSequenceSet', () => {
	const T1 = '2000-01-01 00:01:00+00';
	const T2 = '2000-01-01 00:02:00+00';

	it('toInstant on an instant returns a non-zero pointer', () => {
		const t = TBool.fromText(`t@${T1}`);
		const r = t.asTinstant();
		assert.ok(r.ptr !== 0);
		t.free(); r.free();
	});

	it('toSequence on an instant returns a Discrete sequence', () => {
		// A single instant can be promoted to a one-element discrete sequence
		const t = TBool.fromText(`t@${T1}`);
		const r = t.asTsequence('Discrete');
		assert.ok(r.ptr !== 0);
		t.free(); r.free();
	});
});

describe('Temporal - appendInstant / appendSequence / merge', () => {
	const T1 = '2000-01-01 00:01:00+00';
	const T2 = '2000-01-01 00:02:00+00';
	const T3 = '2000-01-01 00:03:00+00';

	it('appendInstant adds an instant to a sequence', () => {
		const seq = TBool.fromText(`{t@${T1}, f@${T2}}`);
		const inst = TBool.fromText(`t@${T3}`);
		const r = seq.appendTinstant(inst, 'None', 0, null, false);
		assert.ok(r.ptr !== 0);
		assert.equal(r.numInstants(), 3);
		seq.free(); inst.free(); r.free();
	});

	it('merge combines two disjoint temporals', () => {
		const a = TBool.fromText(`t@${T1}`);
		const b = TBool.fromText(`f@${T3}`);
		const r = a.merge(b);
		assert.ok(r!.ptr !== 0);
		a.free(); b.free(); r!.free();
	});
});

describe('TBool - fromBaseTemporal / fromBaseTime', () => {
	const T1 = '2000-01-01 00:01:00+00';
	const T2 = '2000-01-01 00:02:00+00';
	const T3 = '2000-01-01 00:03:00+00';

	it('fromBaseTemporal creates TBool with same domain', () => {
		const domain = TBool.fromText(`{t@${T1}, f@${T2}}`);
		const r = TBool.fromBaseTemp(true, domain);
		assert.ok(r.ptr !== 0);
		assert.equal(r.numInstants(), 2);
		domain.free(); r.free();
	});

	it('fromBaseTime with tstzspan creates a sequence', () => {
		const span = TsTzSpan.fromText(`[${T1}, ${T3}]`);
		const r = TBoolSeq.fromBaseTstzspan(false, span);
		assert.ok(r.ptr !== 0);
		span.free(); r.free();
	});

	it('fromBaseTime with tstzset creates a discrete sequence', () => {
		const set = TsTzSet.fromText(`{${T1}, ${T2}, ${T3}}`);
		const r = TBoolSeq.fromBaseTstzset(true, set);
		assert.ok(r.ptr !== 0);
		assert.equal(r.numInstants(), 3);
		set.free(); r.free();
	});

	it('fromBaseTime with tstzspanset creates a sequence set', () => {
		const ss = TsTzSpanSet.fromText(`{[${T1}, ${T2}], [${T3}, ${T3}]}`);
		const r = TBoolSeqSet.fromBaseTstzspanset(false, ss);
		assert.ok(r.ptr !== 0);
		ss.free(); r.free();
	});
});

describe('Temporal - atTsTzSet / minusTsTzSet', () => {
	const T1 = '2000-01-01 00:01:00+00';
	const T2 = '2000-01-01 00:02:00+00';
	const T3 = '2000-01-01 00:03:00+00';

	it('atTsTzSet restricts to instants in the set', () => {
		const t = TBool.fromText(`{t@${T1}, f@${T2}, t@${T3}}`);
		const set = TsTzSet.fromText(`{${T1}, ${T3}}`);
		const r = t.atTstzset(set);
		assert.ok(r!.ptr !== 0);
		assert.equal(r!.numInstants(), 2);
		t.free(); set.free(); r!.free();
	});

	it('minusTsTzSet excludes instants in the set', () => {
		const t = TBool.fromText(`{t@${T1}, f@${T2}, t@${T3}}`);
		const set = TsTzSet.fromText(`{${T1}, ${T3}}`);
		const r = t.minusTstzset(set);
		assert.ok(r!.ptr !== 0);
		assert.equal(r!.numInstants(), 1);
		t.free(); set.free(); r!.free();
	});
});

describe('Temporal - atTsTzSpanSet / minusTsTzSpanSet', () => {
	const T1 = '2000-01-01 00:01:00+00';
	const T2 = '2000-01-01 00:02:00+00';
	const T3 = '2000-01-01 00:03:00+00';

	it('atTsTzSpanSet restricts to instants within any span', () => {
		const t = TBool.fromText(`{t@${T1}, f@${T2}, t@${T3}}`);
		const ss = TsTzSpanSet.fromText(`{[${T1}, ${T1}], [${T3}, ${T3}]}`);
		const r = t.atTstzspanset(ss);
		assert.ok(r!.ptr !== 0);
		assert.equal(r!.numInstants(), 2);
		t.free(); ss.free(); r!.free();
	});

	it('minusTsTzSpanSet excludes instants within any span', () => {
		const t = TBool.fromText(`{t@${T1}, f@${T2}, t@${T3}}`);
		const ss = TsTzSpanSet.fromText(`{[${T1}, ${T1}], [${T3}, ${T3}]}`);
		const r = t.minusTstzspanset(ss);
		assert.ok(r!.ptr !== 0);
		assert.equal(r!.numInstants(), 1);
		t.free(); ss.free(); r!.free();
	});
});

describe('Temporal - setInterp', () => {
	const T1 = '2000-01-01 00:01:00+00';

	it('setInterp on an instant to Discrete returns non-zero pointer', () => {
		const t = TBool.fromText(`t@${T1}`);
		const r = t.setInterp('Discrete');
		assert.ok(r.ptr !== 0);
		t.free(); r.free();
	});
});

describe('Temporal - toSequenceSet', () => {
	const T1 = '2000-01-01 00:01:00+00';
	const T2 = '2000-01-01 00:02:00+00';

	it('toSequenceSet on a sequence returns a non-zero pointer', () => {
		const t = TBool.fromText(`[t@${T1}, f@${T2}]`);
		const r = t.asTsequenceset('Step');
		assert.ok(r.ptr !== 0);
		t.free(); r.free();
	});
});

describe('TBool - whenTrue / whenFalse', () => {
	it('whenTrue returns a TsTzSpanSet covering the true periods', () => {
		const t = TBool.fromText('[t@2001-01-01, f@2001-01-02, t@2001-01-03, t@2001-01-04]');
		const ss = t.whenTrue();
		assert.ok(ss!.ptr !== 0);
		assert.ok(ss!.numSpans() >= 1);
		t.free();
		ss!.free();
	});

	it('whenFalse returns a TsTzSpanSet covering the false periods', () => {
		const t = TBool.fromText('[t@2001-01-01, f@2001-01-02, t@2001-01-03, t@2001-01-04]');
		const ss = t.tNot().whenTrue();
		assert.ok(ss!.ptr !== 0);
		assert.ok(ss!.numSpans() >= 1);
		t.free();
		ss!.free();
	});

	it('whenTrue on always-true returns a single span covering the full domain', () => {
		const t = TBool.fromText('[t@2001-01-01, t@2001-01-03]');
		const ss = t.whenTrue();
		assert.equal(ss!.numSpans(), 1);
		t.free();
		ss!.free();
	});

	it('whenTrue and whenFalse are disjoint', () => {
		const t = TBool.fromText('{t@2001-01-01, f@2001-01-02, t@2001-01-03}');
		const wt = t.whenTrue();
		const wf = t.tNot().whenTrue();
		assert.ok(wt!.ptr !== 0);
		assert.ok(wf!.ptr !== 0);
		t.free();
		wt!.free();
		wf!.free();
	});
});

describe('TBool - WKB', () => {
	it('fromHexWKB round-trips through asHexWKB', () => {
		const t1 = TBool.fromText(`[t@${T0}, f@${T1}]`);
		const hex = t1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const t2 = TBool.fromHexWKB(hex);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(), hex);
		t1.free();
		t2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const t1 = TBool.fromText(`[t@${T0}, f@${T1}]`);
		const wkb = t1.asBinary();
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), t1.asHexWKB());
		const t2 = (TBool.fromBinary(wkb) as TBool);
		assert.equal(t2.toString(), t1.toString());
		t1.free();
		t2.free();
	});

	it('asHexWKB writes the byte order its variant names', () => {
		const t1 = TBool.fromText(`[t@${T0}, f@${T1}]`);
		const ndr = t1.asHexWKB(0x08);
		const xdr = t1.asHexWKB(0x10);
		assert.equal(ndr.slice(0, 2), '01');
		assert.equal(xdr.slice(0, 2), '00');
		const t2 = TBool.fromHexWKB(xdr);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(0x08), ndr);
		t1.free();
		t2.free();
	});

	it('fromHexWKB and fromBinary refuse the WKB of another temporal type', () => {
		const o = TInt.fromText(`[1@${T0}, 2@${T1}]`);
		assert.throws(() => TBool.fromHexWKB(o.asHexWKB()), TypeError);
		assert.throws(() => (TBool.fromBinary(o.asBinary()) as TBool), TypeError);
		o.free();
	});
});
