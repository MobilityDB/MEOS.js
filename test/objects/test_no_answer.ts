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
import { BigIntSet, TInt, TText } from '../../core/objects/objects.generated.js';
import { timestamptz_in } from '../../core/functions/functions.generated.js';

// The catalog states how a MEOS result says it answers nothing: a scalar by a
// test on its value (`shape.noAnswerTest`), a `bool` beside its one
// out-parameter by being false (`shape.noAnswer` "false"). Either answers null,
// which no value of the answer's own type can be mistaken for.

before(async () => {
	await initMeos();
});

describe('no answer: a false bool beside its one out-parameter', () => {
	it('answers the element a set holds at an index', () => {
		using s = BigIntSet.fromText('{1, 3, 7, 15}');
		assert.equal(s.valueN(4), 15n);
	});

	it('answers null for an index past the end of a set', () => {
		using s = BigIntSet.fromText('{1, 3, 7, 15}');
		assert.equal(s.valueN(5), null);
	});

	it('answers null for a text past the end of a temporal text', () => {
		using t = TText.fromText('[AAA@2000-01-01, BBB@2000-01-02]');
		assert.equal(t.valueN(2), 'BBB');
		assert.equal(t.valueN(3), null);
	});

	it('answers null for a temporal integer at a time it does not cover', () => {
		using t = TInt.fromText('[1@2000-01-01, 2@2000-01-02]');
		assert.equal(t.valueAtTimestamptz(timestamptz_in('2000-01-01', -1), true), 1);
		assert.equal(t.valueAtTimestamptz(timestamptz_in('2001-01-01', -1), true), null);
	});
});

describe('no answer: a scalar whose value the catalog tests', () => {
	it('answers null where two temporal values share no time', () => {
		using a = TInt.fromText('[1@2000-01-01, 1@2000-01-02]');
		using b = TInt.fromText('[1@2001-01-01, 1@2001-01-02]');
		assert.equal(a.alwaysEqual(b), null);
	});

	it('answers the value where they share time', () => {
		using a = TInt.fromText('[1@2000-01-01, 1@2000-01-02]');
		using b = TInt.fromText('[1@2000-01-01, 1@2000-01-02]');
		assert.equal(a.alwaysEqual(b), 1);
	});
});
