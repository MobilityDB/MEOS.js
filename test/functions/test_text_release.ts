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
import { getModule, initMeos } from '../../core/runtime/meos.js';
import {
	text_upper,
	textcat_text_text,
	timestamptz_in,
	ttext_in,
	ttext_start_value,
	ttext_value_at_timestamptz,
} from '../../core/functions/functions.generated.js';

// A text crosses the flat layer as a string, and its wrapper releases every
// value it makes on the way: the text it makes of each string it is handed,
// once MEOS returns, and the text MEOS answers, alone or through an
// out-parameter, once text_to_cstring has copied it, whose string the
// TypeScript wrapper frees once it has read it. The heap of the module only
// grows, so a wrapper that keeps any of them grows it over the calls below.

const BIG = 'x'.repeat(100000);

/** The heap after a first call, then after two hundred more. */
function heapOver(call: () => void): [number, number] {
	call();
	const before = getModule().HEAPU8.length;
	for (let i = 0; i < 200; i++) call();
	return [before, getModule().HEAPU8.length];
}

describe('a text the flat layer converts, released', () => {
	before(async () => {
		await initMeos();
	});

	it('answers MobilityDB\'s values', () => {
		assert.equal(text_upper('abc'), 'ABC');
		assert.equal(textcat_text_text('ab', 'cd'), 'abcd');
		const temp = ttext_in('["a"@2001-01-01, "b"@2001-01-02]');
		assert.equal(ttext_start_value(temp), 'a');
		assert.equal(ttext_value_at_timestamptz(temp, timestamptz_in('2001-01-02', -1), true), 'b');
	});

	it('frees the texts it makes of its arguments and the text MEOS answers', () => {
		const [before, after] = heapOver(() => textcat_text_text(BIG, BIG));
		assert.equal(after, before);
	});

	it('frees a text MEOS answers alone or through an out-parameter', () => {
		const temp = ttext_in(`["${BIG}"@2001-01-01, "${BIG}"@2001-01-02]`);
		const t = timestamptz_in('2001-01-02', -1);
		const [before, after] = heapOver(() => {
			ttext_start_value(temp);
			ttext_value_at_timestamptz(temp, t, true);
		});
		assert.equal(after, before);
	});
});
