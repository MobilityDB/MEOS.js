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

// Port of meos/examples/floatspanset_agg.c, whose #main it mirrors: reads the
// float span sets of data/floatspanset.csv and prints the union of those of
// each of ten groups.

import { performance } from 'node:perf_hooks';

import { FloatSpanSet, SpanSet } from '../core/index.js';
import { fields, print, printElapsed, records } from './common.js';

const NUM_GROUPS = 10;

export function run(): number {
	const start = performance.now();

	const groups: SpanSet[][] = Array.from({ length: NUM_GROUPS }, () => []);
	let numRecords = 0;
	let numNulls = 0;
	for (const line of records('data/floatspanset.csv')) {
		// A record is k,"<span set>", the span set not empty
		const f = fields(line, 2);
		if (f.length !== 2 || f[1].length < 3 || !f[1].startsWith('"') || !f[1].endsWith('"')) {
			print('Record with missing values ignored\n');
			numNulls++;
			continue;
		}
		numRecords++;
		const k = Number(f[0]);
		const ss = FloatSpanSet.fromText(f[1].slice(1, -1));
		groups[k % NUM_GROUPS].push(ss);
		print(`k: ${k}, spanset: ${ss.asText(3)}\n`);
	}
	print(`\n${numRecords} records read.\n${numNulls} incomplete records ignored.\n`);

	for (let i = 0; i < NUM_GROUPS; i++) {
		const union = SpanSet.spansetUnionAgg(groups[i]);
		print('----------\n');
		print(`Group: ${i + 1}\n`);
		print('----------\n');
		print(`spanset: ${union?.asText(3)}\n`);
	}

	printElapsed(start);
	return 0;
}
