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
import { timestamptz_in } from '../../core/functions/functions.generated.js';
import { DateSpan, TsTzSet, TsTzSpan, TsTzSpanSet } from '../../core/objects/objects.generated.js';

// A TimestampTz is a bigint and a DateADT a number: a method taking either a timestamp
// or a value of a class reaches the function of the timestamp.

before(async () => {
	await initMeos();
});

const inside = () => timestamptz_in('2026-01-02 00:00:00+00', -1);
const outside = () => timestamptz_in('2026-01-04 00:00:00+00', -1);
const SPAN = '[2026-01-01 00:00:00+00, 2026-01-03 00:00:00+00]';

describe('generated object layer: a method taking a timestamp', () => {
	it('answers for a span of time', () => {
		using span = TsTzSpan.fromText(SPAN);
		assert.equal(typeof inside(), 'bigint');
		assert.equal(span.contains(inside()), true);
		assert.equal(span.contains(outside()), false);
		assert.equal(span.before(outside()), true);
		assert.equal(span.before(inside()), false);
		using other = TsTzSpan.fromText('[2026-01-02 00:00:00+00, 2026-01-02 12:00:00+00]');
		assert.equal(span.contains(other), true);
	});

	it('answers for a set of timestamps', () => {
		using set = TsTzSet.fromText('{2026-01-01 00:00:00+00, 2026-01-02 00:00:00+00}');
		assert.equal(set.contains(inside()), true);
		assert.equal(set.contains(outside()), false);
		using rest = set.minus(inside())!;
		using expected = TsTzSet.fromText('{2026-01-01 00:00:00+00}');
		assert.ok(rest.eq(expected));
	});

	it('answers for a set of spans of time', () => {
		using spans = TsTzSpanSet.fromText(`{${SPAN}}`);
		assert.equal(spans.contains(inside()), true);
		assert.equal(spans.contains(outside()), false);
		assert.equal(spans.before(outside()), true);
	});

	it('takes a date as a number', () => {
		using dates = DateSpan.fromText('[2000-01-01, 2000-01-11)');
		assert.equal(dates.contains(5), true);
		assert.equal(dates.contains(20), false);
	});
});
