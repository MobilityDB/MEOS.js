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
import { Jsonb, TJsonb } from '../../core/objects/objects.generated.js';

// A temporal JSONB value has two containments, as SQL names them: the
// containment of its JSONB values, `@>` (tjsonbContains), which answers a
// temporal boolean, and the containment of its time, `#@>` (spanContains), which
// every temporal class inherits as `contains` and which answers a boolean. The
// object model names the first after its SQL function, since its operation name
// is the other one's (MEOS-API parser/object_model.py, #_sql_named_operators).

before(async () => {
	await initMeos();
});

describe('generated object layer: the two containments of a temporal JSONB value', () => {
	it('answers whether each JSONB value contains another as a temporal boolean', () => {
		using t = TJsonb.fromText('["{\\"a\\": 1, \\"b\\": 2}"@2001-01-01 00:00:00+00, "{\\"a\\": 2}"@2001-01-02 00:00:00+00]');
		using jb = Jsonb.fromText('{"a": 1}', false);
		using answer = t.tjsonbContains(jb);
		assert.equal(answer.toString(),
			'[t@2001-01-01 00:00:00+00, f@2001-01-02 00:00:00+00]');
		using other = TJsonb.fromText('"{\\"a\\": 1}"@2001-01-01 00:00:00+00');
		using both = t.tjsonbContains(other);
		assert.equal(both.toString(), 't@2001-01-01 00:00:00+00');
	});

	it('answers whether each JSONB value is contained in another as a temporal boolean', () => {
		using t = TJsonb.fromText('["{\\"a\\": 1}"@2001-01-01 00:00:00+00, "{\\"c\\": 3}"@2001-01-02 00:00:00+00]');
		using jb = Jsonb.fromText('{"a": 1, "b": 2}', false);
		using answer = t.tjsonbContained(jb);
		assert.equal(answer.toString(),
			'[t@2001-01-01 00:00:00+00, f@2001-01-02 00:00:00+00]');
	});

	it('states the JSONB value first as a member of the JSONB value', () => {
		using t = TJsonb.fromText('["{\\"a\\": 1}"@2001-01-01 00:00:00+00, "{\\"c\\": 3}"@2001-01-02 00:00:00+00]');
		using jb = Jsonb.fromText('{"a": 1, "b": 2}', false);
		using contains = jb.tjsonbContains(t);
		assert.equal(contains.toString(),
			'[t@2001-01-01 00:00:00+00, f@2001-01-02 00:00:00+00]');
		using contained = jb.tjsonbContained(t);
		assert.equal(contained.toString(),
			'[f@2001-01-01 00:00:00+00, f@2001-01-02 00:00:00+00]');
		using concat = jb.tConcat(t);
		assert.equal(concat.toString(),
			'["{\\"a\\": 1, \\"b\\": 2}"@2001-01-01 00:00:00+00, "{\\"a\\": 1, \\"b\\": 2, \\"c\\": 3}"@2001-01-02 00:00:00+00]');
	});

	it('keeps the inherited contains as the containment of time', () => {
		using t = TJsonb.fromText('["{\\"a\\": 1}"@2001-01-01 00:00:00+00, "{\\"a\\": 2}"@2001-01-03 00:00:00+00]');
		using inside = TJsonb.fromText('"{\\"z\\": 0}"@2001-01-02 00:00:00+00');
		assert.equal(t.contains(inside), true);
	});
});
