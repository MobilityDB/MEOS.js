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

// Port of meos/examples/08_berlinmod_simplify.c, whose #main it mirrors:
// reads the BerlinMOD trips of data/berlinmod_trips.csv and prints how many
// instants each keeps when simplified by Douglas-Peucker and by its
// synchronized distance variant.

import { performance } from 'node:perf_hooks';

import * as F from '../core/functions/functions.generated.js';
import { Temporal } from '../core/index.js';
import { fields, print, printElapsed, records } from './common.js';

// The distance below which an instant is dropped
const DELTA_DISTANCE = 2;

export function run(): number {
	const start = performance.now();

	const trips: { vehId: number; day: number; seq: number; temp: Temporal }[] = [];
	let nulls = 0;
	for (const line of records('data/berlinmod_trips.csv')) {
		const f = fields(line, 5);
		if (f.length !== 5 || f.includes('')) {
			print('Record with missing values ignored\n');
			nulls++;
			continue;
		}
		trips.push({ vehId: Number(f[1]), day: F.date_in(f[2]), seq: Number(f[3]), temp: Temporal.fromHexWKB(f[4]) });
	}
	print(`\n${trips.length} records read.\n${nulls} incomplete records ignored.\n`);

	for (const trip of trips) {
		const dp = trip.temp.douglasPeuckerSimplify(DELTA_DISTANCE, false);
		const sed = trip.temp.douglasPeuckerSimplify(DELTA_DISTANCE, true);
		print(`Vehicle: ${trip.vehId}, Date: ${F.date_out(trip.day)}, Seq: ${trip.seq}, ` +
			`No. of instants: ${trip.temp.numInstants()}, ` +
			`No. of instants DP: ${dp.numInstants()}, ` +
			`No. of instants SED: ${sed.numInstants()}\n`);
	}

	printElapsed(start);
	return 0;
}
