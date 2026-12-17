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
import { Text, TextSet, TText } from '../../core/objects/objects.generated.js';

// An operator whose first operand is a text (`ever_eq_text_ttext`,
// `union_text_set`, `textcat_text_*`): the flat surface takes a text as a
// JavaScript string, so the object layer (codegen/ObjectGenerator.ts) emits it as
// a static of Text taking the text first, as the class's other members on a text
// are, and a name with several overloads chooses among them by the second
// operand's type.

before(async () => {
	await initMeos();
});

describe('generated object layer: operators on a text', () => {
	it('compares a text with every value of a temporal text', () => {
		using t = TText.fromText('["a"@2000-01-01, "b"@2000-01-02]');
		assert.equal(Text.eEqual('a', t), 1);
		assert.equal(Text.eEqual('c', t), 0);
		assert.equal(Text.aEqual('a', t), 0);
	});

	it('answers the union of a text and a set of texts', () => {
		using s = TextSet.fromText('{"b", "c"}');
		using u = Text.union('a', s)!;
		assert.equal(u.toString(), '{"a", "b", "c"}');
	});

	it('concatenates a text with a text, a set of texts or a temporal text', () => {
		assert.equal(Text.textcat('ab', 'cd'), 'abcd');
		using s = TextSet.fromText('{"x", "y"}');
		using cs = Text.concat('a', s) as TextSet;
		assert.equal(cs.toString(), '{"ax", "ay"}');
		using t = TText.fromText('["x"@2000-01-01, "y"@2000-01-02]');
		using ct = Text.tConcat('a', t) as TText;
		assert.equal(ct.toString(), '["ax"@2000-01-01 00:00:00+00, "ay"@2000-01-02 00:00:00+00]');
	});
});
