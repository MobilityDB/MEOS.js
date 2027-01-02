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
import {
	h3index_in,
	h3index_out,
	h3index_eq,
	h3index_get_resolution,
	quadbin_in,
	quadbin_out,
	s2cell_in,
	s2cell_out,
	timestamptz_in,
	timestamptz_out,
	time_in,
	time_out,
	intset_in,
	set_hash,
	meos_free,
	meos_initialize_interrupt_handler,
	datum_ceil,
	datum_floor,
	stbox_in,
	stbox_out,
	stbox_copy,
	stbox_eq,
	inter_stbox_stbox,
} from '../../core/functions/functions.generated.js';

before(async () => {
	await initMeos();
});

// Every wrapper below crosses the ccall boundary with the type the catalog
// states for its slot: a cell id is a 64-bit unsigned bigint, a TimestampTz or
// a TimeADT is a 64-bit integer, a Numeric and a callback are pointers and a
// hash is an unsigned 32-bit integer.

describe('cell ids keep all 64 bits', () => {
	it('an H3Index above 2^53 round-trips exactly', () => {
		const cell = h3index_in('8a2a1072b59ffff');
		assert.equal(typeof cell, 'bigint');
		assert.equal(cell, 0x8a2a1072b59ffffn);
		assert.equal(h3index_out(cell), '8a2a1072b59ffff');
		assert.equal(h3index_eq(cell, 0x8a2a1072b59ffffn), true);
		assert.equal(h3index_eq(cell, 0x8a2a1072b59fffen), false);
		assert.equal(h3index_get_resolution(cell), 10);
	});

	it('a Quadbin above 2^53 round-trips exactly', () => {
		const cell = quadbin_in('480fffffffffffff');
		assert.equal(cell, 0x480fffffffffffffn);
		assert.equal(quadbin_out(cell), '480fffffffffffff');
	});

	it('an S2CellId above 2^53 round-trips exactly', () => {
		const cell = s2cell_in('47c3c3');
		assert.equal(cell, 0x47c3c30000000000n);
		assert.equal(s2cell_out(cell), '47c3c3');
	});
});

describe('64-bit times cross as BigInt', () => {
	it('a TimestampTz result is the number of microseconds', () => {
		assert.equal(timestamptz_in('2000-01-01 00:00:01+00', -1), 1000000n);
	});

	it('a TimestampTz above 2^53 microseconds round-trips exactly', () => {
		// 2^53 + 1 is the first integer a number rounds, here in 2285
		const t = 2n ** 53n + 1n;
		assert.equal(timestamptz_in(timestamptz_out(t), -1), t);
	});

	it('a TimeADT result and argument round-trip', () => {
		const t = time_in('12:34:56', -1);
		assert.equal(t, BigInt((12 * 3600 + 34 * 60 + 56) * 1000000));
		assert.equal(time_out(t), '12:34:56');
	});
});

describe('the internal functions of MEOS are bound', () => {
	it('a Datum is the 64 bits of the value it carries', () => {
		const bits = (value: number) => {
			const view = new DataView(new ArrayBuffer(8));
			view.setFloat64(0, value);
			return view.getBigUint64(0);
		};
		assert.equal(datum_ceil(bits(1.5)), bits(2));
		assert.equal(datum_floor(bits(-1.5)), bits(-2));
	});

	it('a structure is written at the pointer the call is given', () => {
		const a = stbox_in('STBOX X((1,1),(3,3))');
		const b = stbox_in('STBOX X((2,2),(4,4))');
		const apart = stbox_in('STBOX X((5,5),(6,6))');
		const both = stbox_in('STBOX X((2,2),(3,3))');
		const result = stbox_copy(a);
		assert.equal(inter_stbox_stbox(a, b, result), true);
		assert.ok(stbox_eq(result, both), stbox_out(result, 15));
		assert.equal(inter_stbox_stbox(a, apart, result), false);
		for (const box of [a, b, apart, both, result]) meos_free(box);
	});
});

describe('a callback is a pointer', () => {
	it('the interrupt handler setter takes a function pointer, NULL clearing it', () => {
		meos_initialize_interrupt_handler(0);
		assert.equal(time_out(time_in('01:02:03', -1)), '01:02:03');
	});
});

describe('a 32-bit unsigned hash is read as unsigned', () => {
	it('every hash lies in [0, 2^32)', () => {
		for (let i = 0; i < 64; i++) {
			const s = intset_in(`{${i}, ${i * 7 + 1}, ${i * 131 + 5}}`);
			const h = set_hash(s);
			meos_free(s);
			assert.ok(Number.isInteger(h) && h >= 0 && h < 2 ** 32, `hash ${h} of set ${i}`);
		}
	});
});
