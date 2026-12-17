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
import { TBool, TBoolInst, TBoolSeq, TBoolSeqSet, TIntInst, TIntSeq, TIntSeqSet, TFloatInst, TFloatSeq, TFloatSeqSet, wrapTemporal, TSequence, TSequenceSet } from '../../../core/objects/objects.generated.js';

// µs offsets from 2000-01-01 UTC
const T1 = 60_000_000n;   // +1 min
const T2 = 120_000_000n;  // +2 min
const T3 = 180_000_000n;  // +3 min
const T4 = 240_000_000n;  // +4 min

before(async () => { await initMeos(); });

// ─── TBoolInst ──────────────────────────────────────────────────────────────

describe('TBoolInst - fromValue', () => {
	it('creates a non-zero pointer', () => {
		const i = TBoolInst.make(true, T1);
		assert.ok(i.ptr !== 0);
		i.free();
	});

	it('is an instance of TBoolInst and TBool', () => {
		const i = TBoolInst.make(false, T1);
		assert.ok(i instanceof TBoolInst);
		assert.ok(i instanceof TBool);
		i.free();
	});

	it('startValue matches the given value', () => {
		const i = TBoolInst.make(true, T1);
		assert.equal(i.startValue(), true);
		i.free();
	});
});

// ─── TBoolSeq ───────────────────────────────────────────────────────────────

describe('TBoolSeq - fromInstants', () => {
	it('builds a sequence from two instants', () => {
		const i1 = TBoolInst.make(true,  T1);
		const i2 = TBoolInst.make(false, T2);
		const seq = (TSequence.make([i1, i2], true, true, 'Step', true) as TBoolSeq);
		assert.ok(seq.ptr !== 0);
		assert.equal(seq.numInstants(), 2);
		assert.equal(seq.interp(), 'Step');
		i1.free(); i2.free(); seq.free();
	});

	it('respects lowerInc / upperInc bounds', () => {
		const i1 = TBoolInst.make(true,  T1);
		const i2 = TBoolInst.make(false, T2);
		// Step sequences require upperInc=true; test open lower bound instead
		const seq = (TSequence.make([i1, i2], false, true, 'Step', true) as TBoolSeq);
		assert.ok(seq.ptr !== 0);
		i1.free(); i2.free(); seq.free();
	});

	it('startValue / endValue match first/last instants', () => {
		const i1 = TBoolInst.make(true,  T1);
		const i2 = TBoolInst.make(false, T2);
		const seq = (TSequence.make([i1, i2], true, true, 'Step', true) as TBoolSeq);
		assert.equal(seq.startValue(), true);
		assert.equal(seq.endValue(), false);
		i1.free(); i2.free(); seq.free();
	});
});

// ─── TBoolSeqSet ────────────────────────────────────────────────────────────

describe('TBoolSeqSet - fromSequences', () => {
	it('builds a sequence set from two sequences', () => {
		const i1 = TBoolInst.make(true,  T1);
		const i2 = TBoolInst.make(false, T2);
		const i3 = TBoolInst.make(true,  T3);
		const i4 = TBoolInst.make(false, T4);
		const s1 = (TSequence.make([i1, i2], true, true, 'Step', true) as TBoolSeq);
		const s2 = (TSequence.make([i3, i4], true, true, 'Step', true) as TBoolSeq);
		const ss = (TSequenceSet.make([s1, s2], true) as TBoolSeqSet);
		assert.ok(ss.ptr !== 0);
		assert.equal(ss.numInstants(), 4);
		i1.free(); i2.free(); i3.free(); i4.free();
		s1.free(); s2.free(); ss.free();
	});
});

// ─── TIntInst ───────────────────────────────────────────────────────────────

describe('TIntInst - fromValue', () => {
	it('creates a non-zero pointer with correct value', () => {
		const i = TIntInst.make(42, T1);
		assert.ok(i.ptr !== 0);
		assert.equal(i.startValue(), 42);
		i.free();
	});
});

// ─── TIntSeq ────────────────────────────────────────────────────────────────

describe('TIntSeq - fromInstants', () => {
	it('builds a stepwise sequence from three instants', () => {
		const i1 = TIntInst.make(1, T1);
		const i2 = TIntInst.make(3, T2);
		const i3 = TIntInst.make(6, T3);
		const seq = (TSequence.make([i1, i2, i3], true, true, 'Step', true) as TIntSeq);
		assert.ok(seq.ptr !== 0);
		assert.equal(seq.numInstants(), 3);
		assert.equal(seq.startValue(), 1);
		assert.equal(seq.endValue(), 6);
		assert.equal(seq.interp(), 'Step');
		i1.free(); i2.free(); i3.free(); seq.free();
	});
});

// ─── TIntSeqSet ─────────────────────────────────────────────────────────────

describe('TIntSeqSet - fromSequences', () => {
	it('builds a sequence set from two sequences', () => {
		const i1 = TIntInst.make(1, T1);
		const i2 = TIntInst.make(2, T2);
		const i3 = TIntInst.make(5, T3);
		const i4 = TIntInst.make(9, T4);
		const s1 = (TSequence.make([i1, i2], true, true, 'Step', true) as TIntSeq);
		const s2 = (TSequence.make([i3, i4], true, true, 'Step', true) as TIntSeq);
		const ss = (TSequenceSet.make([s1, s2], true) as TIntSeqSet);
		assert.ok(ss.ptr !== 0);
		assert.equal(ss.numInstants(), 4);
		i1.free(); i2.free(); i3.free(); i4.free();
		s1.free(); s2.free(); ss.free();
	});
});

// ─── TFloatInst ─────────────────────────────────────────────────────────────

describe('TFloatInst - fromValue', () => {
	it('creates a non-zero pointer with correct value', () => {
		const i = TFloatInst.make(3.14, T1);
		assert.ok(i.ptr !== 0);
		assert.ok(Math.abs(i.startValue() - 3.14) < 1e-9);
		i.free();
	});
});

// ─── TFloatSeq ──────────────────────────────────────────────────────────────

describe('TFloatSeq - fromInstants (Linear)', () => {
	it('builds a linear sequence from two instants', () => {
		const i1 = TFloatInst.make(1.0, T1);
		const i2 = TFloatInst.make(5.0, T2);
		const seq = (TSequence.make([i1, i2], true, true, 'Linear', true) as TFloatSeq);
		assert.ok(seq.ptr !== 0);
		assert.equal(seq.numInstants(), 2);
		assert.equal(seq.interp(), 'Linear');
		assert.ok(Math.abs(seq.startValue() - 1.0) < 1e-9);
		assert.ok(Math.abs(seq.endValue()   - 5.0) < 1e-9);
		i1.free(); i2.free(); seq.free();
	});
});

describe('TFloatSeq - fromInstants (Stepwise)', () => {
	it('builds a stepwise sequence from two instants', () => {
		const i1 = TFloatInst.make(1.0, T1);
		const i2 = TFloatInst.make(5.0, T2);
		const seq = (TSequence.make([i1, i2], true, true, 'Step', true) as TFloatSeq);
		assert.ok(seq.ptr !== 0);
		assert.equal(seq.interp(), 'Step');
		i1.free(); i2.free(); seq.free();
	});
});

// ─── TFloatSeqSet ───────────────────────────────────────────────────────────

describe('TFloatSeqSet - fromSequences', () => {
	it('builds a sequence set from two linear sequences', () => {
		const i1 = TFloatInst.make(1.0, T1);
		const i2 = TFloatInst.make(2.0, T2);
		const i3 = TFloatInst.make(5.0, T3);
		const i4 = TFloatInst.make(9.0, T4);
		const s1 = (TSequence.make([i1, i2], true, false, 'Linear', true) as TFloatSeq);
		const s2 = (TSequence.make([i3, i4], true, true, 'Linear', true) as TFloatSeq);
		const ss = (TSequenceSet.make([s1, s2], true) as TFloatSeqSet);
		assert.ok(ss.ptr !== 0);
		assert.equal(ss.numInstants(), 4);
		i1.free(); i2.free(); i3.free(); i4.free();
		s1.free(); s2.free(); ss.free();
	});
});

// ─── TemporalFactory ────────────────────────────────────────────────────────

describe('TemporalFactory - createTBool', () => {
	it('routes an Instant pointer to TBoolInst', () => {
		const src = TBoolInst.make(true, T1);
		const routed = wrapTemporal(src.ptr);
		assert.ok(routed instanceof TBoolInst);
		src.free();
	});

	it('routes a Sequence pointer to TBoolSeq', () => {
		const i1 = TBoolInst.make(true,  T1);
		const i2 = TBoolInst.make(false, T2);
		const seq = (TSequence.make([i1, i2], true, true, 'Step', true) as TBoolSeq);
		const routed = wrapTemporal(seq.ptr);
		assert.ok(routed instanceof TBoolSeq);
		i1.free(); i2.free(); seq.free();
	});

	it('routes a SequenceSet pointer to TBoolSeqSet', () => {
		const i1 = TBoolInst.make(true,  T1);
		const i2 = TBoolInst.make(false, T2);
		const i3 = TBoolInst.make(true,  T3);
		const i4 = TBoolInst.make(false, T4);
		const s1 = (TSequence.make([i1, i2], true, true, 'Step', true) as TBoolSeq);
		const s2 = (TSequence.make([i3, i4], true, true, 'Step', true) as TBoolSeq);
		const ss = (TSequenceSet.make([s1, s2], true) as TBoolSeqSet);
		const routed = wrapTemporal(ss.ptr);
		assert.ok(routed instanceof TBoolSeqSet);
		i1.free(); i2.free(); i3.free(); i4.free();
		s1.free(); s2.free(); ss.free();
	});
});

describe('TemporalFactory - createTInt', () => {
	it('routes an Instant to TIntInst', () => {
		const i = TIntInst.make(7, T1);
		assert.ok(wrapTemporal(i.ptr) instanceof TIntInst);
		i.free();
	});

	it('routes a Sequence to TIntSeq', () => {
		const i1 = TIntInst.make(1, T1);
		const i2 = TIntInst.make(2, T2);
		const seq = (TSequence.make([i1, i2], true, true, 'Step', true) as TIntSeq);
		assert.ok(wrapTemporal(seq.ptr) instanceof TIntSeq);
		i1.free(); i2.free(); seq.free();
	});
});

describe('TemporalFactory - createTFloat', () => {
	it('routes an Instant to TFloatInst', () => {
		const i = TFloatInst.make(1.5, T1);
		assert.ok(wrapTemporal(i.ptr) instanceof TFloatInst);
		i.free();
	});

	it('routes a Sequence to TFloatSeq', () => {
		const i1 = TFloatInst.make(1.0, T1);
		const i2 = TFloatInst.make(2.0, T2);
		const seq = (TSequence.make([i1, i2], true, true, 'Linear', true) as TFloatSeq);
		assert.ok(wrapTemporal(seq.ptr) instanceof TFloatSeq);
		i1.free(); i2.free(); seq.free();
	});
});
