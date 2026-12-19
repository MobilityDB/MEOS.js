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
import { readFileSync } from 'node:fs';
import { before, describe, it } from 'node:test';
import { initMeos } from '../../core/runtime/meos.js';
import { meos_full_version, meos_version } from '../../core/functions/functions.generated.js';
import { MEOSJS_VERSION, meosjs_full_version, meosjs_version } from '../../core/functions/version.generated.js';

// MEOS.js answers its own version under its own name and that of the MEOS it links
// under MEOS's, never another binding's, as test_string_size.ts reads meos_version.
// The version it states is the one package.json states.

describe('the version of MEOS.js', () => {
	before(async () => {
		await initMeos();
	});

	it('states the version package.json states', () => {
		const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
		assert.equal(MEOSJS_VERSION, pkg.version);
	});

	it('answers its version under its own name', () => {
		assert.equal(meosjs_version(), `MEOS.js ${MEOSJS_VERSION}`);
		assert.match(meos_version(), /^MEOS /);
	});

	it('answers its full version as its version followed by that of MEOS', () => {
		assert.match(meos_full_version(), /^MEOS /);
		assert.equal(meosjs_full_version(), `${meosjs_version()}, ${meos_full_version()}`);
	});
});
