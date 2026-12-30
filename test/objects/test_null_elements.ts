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
// MobilityDB refuses a NULL element of an array, so a method refuses a null one
// before any of the array reaches MEOS (#method of codegen/ObjectGenerator.ts), as
// test_parallel_arrays.ts tests for arrays of different lengths. A NULL row of an
// aggregate is skipped, as a null value of its method is.

import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { initMeos } from '../../core/runtime/meos.js';
import { temporal_num_instants } from '../../core/functions/functions.generated.js';
import { FloatSet, Geo, IntSpan, Jsonb, SpanSet, TFloat, TInt } from '../../core/objects/objects.generated.js';

before(async () => {
	await initMeos();
});

// The type of an array states no null, which a caller in JavaScript may give.
const NULL = null as never;

describe('a null argument', () => {
	const refused = { name: 'MeosInvalidArgException', message: /Null pointer not allowed/ };

	it('answers the error of MEOS where MEOS needs the value', () => {
		using value = TInt.fromText('1@2000-01-01');
		assert.throws(() => value.eq(NULL), refused);
		assert.throws(() => value.shiftTime(NULL), refused);
		assert.throws(() => temporal_num_instants(NULL), refused);
	});

	it('is read where its NULL has a meaning', () => {
		using value = TInt.fromText('1@2000-01-01');
		using merged = value.merge(NULL) as TInt;
		assert.ok(merged.eq(value));
	});
});

describe('generated object layer: a null element of an array', () => {
	const calls: Record<string, () => unknown> = {
		numbers: () => FloatSet.make([1.5, NULL, 4]),
		texts: () => Jsonb.makeTwoArg(['a', NULL], ['1', '2']),
		spans: () => SpanSet.make([IntSpan.fromText('[0, 1)'), NULL]),
		geometries: () => Geo.collectGarray([Geo.fromText('POINT(1 1)', 0), NULL]),
	};
	for (const [name, call] of Object.entries(calls))
		it(`is refused among ${name}`, () => {
			assert.throws(call, { name: 'TypeError', message: 'null array element not allowed in this context' });
		});

	it('is the JSON null among the values of an object', () => {
		using object = Jsonb.makeTwoArg(['a', 'b'], ['1', null]);
		using same = Jsonb.fromText('{"a": "1", "b": null}', false);
		assert.equal(object.toString(), same.toString());
	});

	it('is a row an aggregate skips', () => {
		const values = [TFloat.fromText('1@2000-01-01'), NULL, TFloat.fromText('3@2000-01-01')];
		using most = TFloat.tMaxAgg(values) as TFloat;
		using least = TFloat.tMinAgg(values) as TFloat;
		assert.equal(most.maxValue(), 3);
		assert.equal(least.minValue(), 1);
	});
});
