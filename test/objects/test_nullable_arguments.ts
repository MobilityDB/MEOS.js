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
import { initMeos } from '../../core/runtime/meos.js';
import { TFloat, TFloatInst } from '../../core/objects/objects.generated.js';

// An argument MEOS takes as NULL (its @nullable, the shape's `nullable`) is a
// method's argument that can be null, which crosses as a null pointer, beside the
// optional block of pixels of test_blocks.ts. The gap a temporal_append_tinstant
// splits a sequence at is the one its maxt states, and none when maxt is null: a
// zero interval is not null, as it splits at every gap of time.

before(async () => {
	await initMeos();
});

describe('generated object layer: an argument MEOS takes as NULL', () => {
	it('appends an instant across a gap of time when maxt is null', () => {
		using seq = TFloat.fromText('[1@2001-01-01, 2@2001-01-02]');
		using inst = TFloatInst.make(3, TFloat.fromText('3@2001-01-04').startTimestamptz());
		using appended = seq.appendTinstant(inst, 'Linear', 0, null, false);
		assert.equal(appended.asText(), '[1@2001-01-01 00:00:00+00, 2@2001-01-02 00:00:00+00, 3@2001-01-04 00:00:00+00]');
		assert.equal(appended.numSequences(), 1);
	});

	it('splits at a gap of time longer than maxt', () => {
		using seq = TFloat.fromText('[1@2001-01-01, 2@2001-01-02]');
		using inst = TFloatInst.make(3, TFloat.fromText('3@2001-01-04').startTimestamptz());
		using appended = seq.appendTinstant(inst, 'Linear', 0, { time: 0n, day: 1, month: 0 }, false);
		assert.equal(appended.asText(), '{[1@2001-01-01 00:00:00+00, 2@2001-01-02 00:00:00+00], [3@2001-01-04 00:00:00+00]}');
		assert.equal(appended.numSequences(), 2);
	});

	it('splits at every gap of time when maxt is a zero interval', () => {
		using seq = TFloat.fromText('[1@2001-01-01, 2@2001-01-02]');
		using inst = TFloatInst.make(3, TFloat.fromText('3@2001-01-03').startTimestamptz());
		using appended = seq.appendTinstant(inst, 'Linear', 0, { time: 0n, day: 0, month: 0 }, false);
		assert.equal(appended.numSequences(), 2);
	});
});
