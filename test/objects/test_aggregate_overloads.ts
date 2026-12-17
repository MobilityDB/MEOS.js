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
import { TFloat, TInt } from '../../core/objects/objects.generated.js';

// An aggregate several transitions serve under one name, one per type of its
// values (tsum is tint_tsum_transfn over tint and tfloat_tsum_transfn over
// tfloat), is a static method of each value's class: the catalog names that
// class by the SQL type of the aggregate's values, the prefix of its leaf of the
// lattice. Each answer is the one MobilityDB's 040_temporal_aggfuncs test states
// for the same values, as test_aggregates.ts states the raster aggregates'.

before(async () => {
	await initMeos();
});

describe('generated object layer: an aggregate a transition per type serves', () => {
	it('sums two temporal floats where they overlap', () => {
		const values = [
			TFloat.fromText('[1@2001-01-01, 2@2001-01-03, 1@2001-01-05, 2@2001-01-07]'),
			TFloat.fromText('[3@2001-01-02, 4@2001-01-06]'),
		];
		using sum = TFloat.tSum(values)!;
		using expected = TFloat.fromText('{[1@2001-01-01, 1.5@2001-01-02), '
			+ '[4.5@2001-01-02, 5.25@2001-01-03, 4.75@2001-01-05, 5.5@2001-01-06], '
			+ '(1.5@2001-01-06, 2@2001-01-07]}');
		assert.equal(sum.asText(), expected.asText());
		values.forEach(v => v[Symbol.dispose]());
	});

	it('takes the minimum of one temporal integer as that value', () => {
		const values = [TInt.fromText('1@2001-01-01')];
		using min = TInt.tMinAgg(values)!;
		using expected = TInt.fromText('{1@2001-01-01}');
		assert.equal(min.asText(), expected.asText());
		values.forEach(v => v[Symbol.dispose]());
	});

	it('answers NULL over no values', () => {
		assert.equal(TInt.tMinAgg([]), null);
		assert.equal(TFloat.tSum([]), null);
	});
});
