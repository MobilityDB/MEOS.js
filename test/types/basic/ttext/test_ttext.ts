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
import { TsTzSet, TsTzSpan, TsTzSpanSet, Text, TText, TTextInst, TTextSeq, TTextSeqSet, TBool, wrapTemporal, TSequence, TSequenceSet } from '../../../../core/objects/objects.generated.js';

// µs offsets from 2000-01-01 UTC
const T1 = 60_000_000n;   // +1 min
const T2 = 120_000_000n;  // +2 min
const T3 = 180_000_000n;  // +3 min
const T4 = 240_000_000n;  // +4 min

// ISO timestamps for WKT strings
const TS1 = '2000-01-01 00:01:00+00';
const TS2 = '2000-01-01 00:02:00+00';
const TS3 = '2000-01-01 00:03:00+00';
const TS4 = '2000-01-01 00:04:00+00';

before(async () => { await initMeos(); });

// ─── TText - Instant ─────────────────────────────────────────────────────────

describe('TText - Instant', () => {
	it('fromString returns a non-zero inner pointer', () => {
		const t = TText.fromText(`hello@${TS1}`);
		assert.ok(t.ptr !== 0);
		t.free();
	});

	it('toString round-trips WKT', () => {
		const t = TText.fromText(`hello@${TS1}`);
		assert.ok(t.toString().includes('hello'));
		t.free();
	});

	it('startValue / endValue on instant', () => {
		const t = TText.fromText(`hello@${TS1}`);
		assert.equal(t.startValue(), 'hello');
		assert.equal(t.endValue(), 'hello');
		t.free();
	});

	it('interpolation of an instant is None', () => {
		const t = TText.fromText(`hello@${TS1}`);
		assert.equal(t.interp(), 'None');
		t.free();
	});
});

// ─── TText - Sequence ────────────────────────────────────────────────────────

describe('TText - Sequence', () => {
	it('fromString parses a step sequence', () => {
		const t = TText.fromText(`[hello@${TS1}, world@${TS2}]`);
		assert.ok(t.ptr !== 0);
		assert.equal(t.startValue(), 'hello');
		assert.equal(t.endValue(), 'world');
		t.free();
	});

	it('numInstants = 2', () => {
		const t = TText.fromText(`[hello@${TS1}, world@${TS2}]`);
		assert.equal(t.numInstants(), 2);
		t.free();
	});

	it('interpolation is Stepwise', () => {
		const t = TText.fromText(`[hello@${TS1}, world@${TS2}]`);
		assert.equal(t.interp(), 'Step');
		t.free();
	});

	it('minValue / maxValue (lexicographic)', () => {
		const t = TText.fromText(`[apple@${TS1}, zebra@${TS2}]`);
		assert.equal(t.minValue(), 'apple');
		assert.equal(t.maxValue(), 'zebra');
		t.free();
	});
});

// ─── TText - SequenceSet ─────────────────────────────────────────────────────

describe('TText - SequenceSet', () => {
	it('fromString parses a sequence set', () => {
		const t = TText.fromText(`{[hello@${TS1}, world@${TS2}], [foo@${TS3}, bar@${TS4}]}`);
		assert.ok(t.ptr !== 0);
		assert.equal(t.numInstants(), 4);
		t.free();
	});
});

// ─── Text operations ─────────────────────────────────────────────────────────

describe('TText - text operations', () => {
	it('upper() uppercases all values', () => {
		const t = TText.fromText(`[hello@${TS1}, world@${TS2}]`);
		const up = t.upper();
		assert.equal(up.startValue(), 'HELLO');
		assert.equal(up.endValue(), 'WORLD');
		t.free(); up.free();
	});

	it('lower() lowercases all values', () => {
		const t = TText.fromText(`[HELLO@${TS1}, WORLD@${TS2}]`);
		const lo = t.lower();
		assert.equal(lo.startValue(), 'hello');
		assert.equal(lo.endValue(), 'world');
		t.free(); lo.free();
	});

	it('initcap() capitalizes first letter of each word', () => {
		const t = TText.fromText(`hello world@${TS1}`);
		const ic = t.initcap();
		assert.equal(ic.startValue(), 'Hello World');
		t.free(); ic.free();
	});

	it('concat(string) appends a suffix', () => {
		const t = TText.fromText(`hello@${TS1}`);
		const r = t.tConcat('!');
		assert.equal(r!.startValue(), 'hello!');
		t.free(); r!.free();
	});

	it('concat(TText) concatenates two temporals', () => {
		const a = TText.fromText(`foo@${TS1}`);
		const b = TText.fromText(`bar@${TS1}`);
		const r = a.tConcat(b);
		assert.equal(r!.startValue(), 'foobar');
		a.free(); b.free(); r!.free();
	});

	it('prepend(string) prepends a prefix', () => {
		const t = TText.fromText(`world@${TS1}`);
		const r = Text.tConcat('hello ', t) as TText;
		assert.equal(r.startValue(), 'hello world');
		t.free(); r.free();
	});
});

// ─── Restrictions ────────────────────────────────────────────────────────────

describe('TText - restrictions', () => {
	it('at(value) restricts to matching instants', () => {
		const t = TText.fromText(`[hello@${TS1}, world@${TS2}]`);
		const r = t.atValue('hello');
		assert.ok(r !== null);
		assert.equal(r!.startValue(), 'hello');
		t.free(); r!.free();
	});

	it('at(value) returns null when value not present', () => {
		const t = TText.fromText(`hello@${TS1}`);
		const r = t.atValue('missing');
		assert.equal(r, null);
		t.free();
	});

	it('minus(value) excludes matching instants', () => {
		const t = TText.fromText(`[hello@${TS1}, world@${TS2}]`);
		const r = t.minusValue('hello');
		assert.ok(r !== null);
		assert.equal(r!.startValue(), 'world');
		t.free(); r!.free();
	});
});

// ─── Ever / Always comparisons ───────────────────────────────────────────────

describe('TText - ever/always comparisons', () => {
	it('everEq returns true when value exists', () => {
		const t = TText.fromText(`[hello@${TS1}, world@${TS2}]`);
		assert.ok(t.eEqual('hello'));
		assert.ok(!t.eEqual('missing'));
		t.free();
	});

	it('alwaysEq returns true only when all values match', () => {
		const t = TText.fromText(`hello@${TS1}`);
		assert.ok(t.aEqual('hello'));
		assert.ok(!t.aEqual('world'));
		t.free();
	});

	it('neverEq is complement of everEq', () => {
		const t = TText.fromText(`hello@${TS1}`);
		assert.ok(!t.eEqual('world'));
		assert.ok(!!t.eEqual('hello'));
		t.free();
	});

	it('everLt / alwaysLt (lexicographic)', () => {
		const t = TText.fromText(`apple@${TS1}`);
		assert.ok(t.eLessThan('zebra'));
		assert.ok(t.aLessThan('zebra'));
		assert.ok(!t.eLessThan('aaa'));
		t.free();
	});
});

// ─── valueAtTimestamp ────────────────────────────────────────────────────────

describe('TText - valueAtTimestamp', () => {
	it('returns the correct value at a matching timestamp', () => {
		const t = TText.fromText(`hello@${TS1}`);
		assert.equal(t.valueAtTimestamptz(T1, true), 'hello');
		t.free();
	});

	it('returns null when outside the temporal domain', () => {
		const t = TText.fromText(`hello@${TS1}`);
		assert.equal(t.valueAtTimestamptz(T2, true), null);
		t.free();
	});
});

// ─── fromBaseTemporal / fromBaseTime ─────────────────────────────────────────

describe('TText - fromBaseTemporal', () => {
	it('creates a TText with constant value over the same domain', () => {
		const domain = TText.fromText(`[hello@${TS1}, world@${TS2}]`);
		const t = TText.fromBaseTemp('foo', domain);
		assert.ok(t.ptr !== 0);
		assert.equal(t.startValue(), 'foo');
		assert.equal(t.endValue(), 'foo');
		domain.free(); t.free();
	});
});

describe('TText - fromBaseTime', () => {
	it('fromBaseTime with TsTzSpan creates a sequence', () => {
		const span = TsTzSpan.fromText(`[${TS1}, ${TS2}]`);
		const t = TTextSeq.fromBaseTstzspan('hello', span);
		assert.ok(t.ptr !== 0);
		assert.equal(t.startValue(), 'hello');
		span.free(); t.free();
	});

	it('fromBaseTime with TsTzSet creates a discrete sequence', () => {
		const set = TsTzSet.fromText(`{${TS1}, ${TS2}}`);
		const t = TTextSeq.fromBaseTstzset('hello', set);
		assert.ok(t.ptr !== 0);
		set.free(); t.free();
	});

	it('fromBaseTime with TsTzSpanSet creates a sequence set', () => {
		const ss = TsTzSpanSet.fromText(`{[${TS1}, ${TS2}], [${TS3}, ${TS4}]}`);
		const t = TTextSeqSet.fromBaseTstzspanset('hello', ss);
		assert.ok(t.ptr !== 0);
		ss.free(); t.free();
	});
});

// ─── TTextInst ───────────────────────────────────────────────────────────────

describe('TTextInst - fromValue', () => {
	it('creates a non-zero pointer with correct value', () => {
		const i = TTextInst.make('hello', T1);
		assert.ok(i.ptr !== 0);
		assert.equal(i.startValue(), 'hello');
		i.free();
	});

	it('is an instance of TTextInst and TText', () => {
		const i = TTextInst.make('hello', T1);
		assert.ok(i instanceof TTextInst);
		assert.ok(i instanceof TText);
		i.free();
	});
});

// ─── TTextSeq ────────────────────────────────────────────────────────────────

describe('TTextSeq - fromInstants', () => {
	it('builds a stepwise sequence from two instants', () => {
		const i1 = TTextInst.make('hello', T1);
		const i2 = TTextInst.make('world', T2);
		const seq = (TSequence.make([i1, i2], true, true, 'Step', true) as TTextSeq);
		assert.ok(seq.ptr !== 0);
		assert.equal(seq.numInstants(), 2);
		assert.equal(seq.interp(), 'Step');
		assert.equal(seq.startValue(), 'hello');
		assert.equal(seq.endValue(), 'world');
		i1.free(); i2.free(); seq.free();
	});
});

// ─── TTextSeqSet ─────────────────────────────────────────────────────────────

describe('TTextSeqSet - fromSequences', () => {
	it('builds a sequence set from two sequences', () => {
		const i1 = TTextInst.make('hello', T1);
		const i2 = TTextInst.make('world', T2);
		const i3 = TTextInst.make('foo',   T3);
		const i4 = TTextInst.make('bar',   T4);
		const s1 = (TSequence.make([i1, i2], true, true, 'Step', true) as TTextSeq);
		const s2 = (TSequence.make([i3, i4], true, true, 'Step', true) as TTextSeq);
		const ss = (TSequenceSet.make([s1, s2], true) as TTextSeqSet);
		assert.ok(ss.ptr !== 0);
		assert.equal(ss.numInstants(), 4);
		i1.free(); i2.free(); i3.free(); i4.free();
		s1.free(); s2.free(); ss.free();
	});
});

// ─── TemporalFactory ─────────────────────────────────────────────────────────

describe('TemporalFactory - createTText', () => {
	it('routes an Instant pointer to TTextInst', () => {
		const i = TTextInst.make('hello', T1);
		const r = wrapTemporal(i.ptr);
		assert.ok(r instanceof TTextInst);
		i.free();
	});

	it('routes a Sequence pointer to TTextSeq', () => {
		const i1 = TTextInst.make('hello', T1);
		const i2 = TTextInst.make('world', T2);
		const seq = (TSequence.make([i1, i2], true, true, 'Step', true) as TTextSeq);
		const r = wrapTemporal(seq.ptr);
		assert.ok(r instanceof TTextSeq);
		i1.free(); i2.free(); seq.free();
	});

	it('routes a SequenceSet pointer to TTextSeqSet', () => {
		const i1 = TTextInst.make('hello', T1);
		const i2 = TTextInst.make('world', T2);
		const i3 = TTextInst.make('foo',   T3);
		const i4 = TTextInst.make('bar',   T4);
		const s1 = (TSequence.make([i1, i2], true, true, 'Step', true) as TTextSeq);
		const s2 = (TSequence.make([i3, i4], true, true, 'Step', true) as TTextSeq);
		const ss = (TSequenceSet.make([s1, s2], true) as TTextSeqSet);
		const r = wrapTemporal(ss.ptr);
		assert.ok(r instanceof TTextSeqSet);
		i1.free(); i2.free(); i3.free(); i4.free();
		s1.free(); s2.free(); ss.free();
	});
});

describe('TText - WKB', () => {
	it('fromHexWKB round-trips through asHexWKB', () => {
		const t1 = TText.fromText(`["a"@${TS1}, "bc"@${TS2}]`);
		const hex = t1.asHexWKB();
		assert.ok(typeof hex === 'string' && hex.length > 0);
		const t2 = TText.fromHexWKB(hex);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(), hex);
		t1.free();
		t2.free();
	});

	it('fromBinary round-trips through asBinary', () => {
		const t1 = TText.fromText(`["a"@${TS1}, "bc"@${TS2}]`);
		const wkb = t1.asBinary();
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
		assert.equal(Buffer.from(wkb).toString('hex').toUpperCase(), t1.asHexWKB());
		const t2 = (TText.fromBinary(wkb) as TText);
		assert.equal(t2.toString(), t1.toString());
		t1.free();
		t2.free();
	});

	it('asHexWKB writes the byte order its variant names', () => {
		const t1 = TText.fromText(`["a"@${TS1}, "bc"@${TS2}]`);
		const ndr = t1.asHexWKB(0x08);
		const xdr = t1.asHexWKB(0x10);
		assert.equal(ndr.slice(0, 2), '01');
		assert.equal(xdr.slice(0, 2), '00');
		const t2 = TText.fromHexWKB(xdr);
		assert.equal(t2.toString(), t1.toString());
		assert.equal(t2.asHexWKB(0x08), ndr);
		t1.free();
		t2.free();
	});

	it('fromHexWKB and fromBinary refuse the WKB of another temporal type', () => {
		const o = TBool.fromText(`[t@${TS1}, f@${TS2}]`);
		assert.throws(() => TText.fromHexWKB(o.asHexWKB()), TypeError);
		assert.throws(() => (TText.fromBinary(o.asBinary()) as TText), TypeError);
		o.free();
	});
});
