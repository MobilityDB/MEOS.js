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
// An array of texts crosses as an array of strings, as a text the flat layer
// takes or answers alone is a string: #arrayElement of codegen/ObjectGenerator.ts
// reads each text MEOS answers with F.takeText, and #method makes each text it
// takes with F.makeText. The values are those MobilityDB's SQL functions answer
// for the same arguments.

import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { initMeos } from '../../core/runtime/meos.js';
import { Jsonb, TText } from '../../core/objects/objects.generated.js';

before(async () => {
	await initMeos();
});

describe('generated object layer: an array of texts, as strings', () => {
	it('answers the values of a temporal text', () => {
		using t = TText.fromText('["a"@2000-01-01, "b"@2000-01-02, "a"@2000-01-03]');
		assert.deepEqual(t.values(), ['a', 'b']);
	});

	it('answers the keys of a JSON object', () => {
		using jb = Jsonb.fromText('{"a": 1, "b": "x"}', false);
		assert.deepEqual(jb.objectKeys(), ['a', 'b']);
	});

	it('answers the elements of a JSON array as text', () => {
		using jb = Jsonb.fromText('[1, "x", true]', false);
		assert.deepEqual(jb.arrayElementsText(), ['1', 'x', 'true']);
	});

	it('deletes the keys it is handed from a JSON object', () => {
		using jb = Jsonb.fromText('{"a": 1, "b": "x", "c": 2}', false);
		using kept = jb.deleteArray(['a', 'c']);
		assert.equal(kept.toString(), '{"b": "x"}');
	});

	it('follows the path it is handed', () => {
		using jb = Jsonb.fromText('{"a": {"b": ["x", "y"]}}', false);
		assert.equal(jb.extractPathText(['a', 'b', '1']), 'y');
	});

	it('builds a JSON object from its keys and values', () => {
		using jb = Jsonb.make(['a', '1', 'b', 'x']);
		assert.equal(jb.toString(), '{"a": "1", "b": "x"}');
	});
});
