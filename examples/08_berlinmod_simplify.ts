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
