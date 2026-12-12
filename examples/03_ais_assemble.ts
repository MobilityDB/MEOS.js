// Port of meos/examples/03_ais_assemble.c, whose #main it mirrors step by
// step: reads the AIS instants of data/ais_instants.csv, assembles the trip
// and the speed over ground of each ship, and writes them to
// data/ais_trips_new.csv.

import * as fs from 'node:fs';
import { performance } from 'node:perf_hooks';

import * as F from '../core/functions/functions.generated.js';
import { TFloatInst, TPoint, TSequence, wrapGeo, type TFloat, type Temporal } from '../core/index.js';
import { print, printElapsed, records } from './common.js';

// One '*' marker is printed every NUM_INSTS_BATCH instants
const NUM_INSTS_BATCH = 10000;
// The number of ships in the input file
const MAX_TRIPS = 5;

export function run(): number {
	const start = performance.now();

	// The ships in the order they first appear, and the instants of each
	const mmsis: number[] = [];
	const tripInstants: Temporal[][] = [];
	const sogInstants: Temporal[][] = [];
	let numRecords = 0;
	let numNulls = 0;

	print(`Reading the instants (one '*' marker every ${NUM_INSTS_BATCH} instants)\n`);
	for (const line of records('data/ais_instants.csv')) {
		const f = line.split(',');
		if (f.length !== 5 || f.includes('')) {
			print('Record with missing values ignored\n');
			numNulls++;
			continue;
		}
		numRecords++;
		if (numRecords % NUM_INSTS_BATCH === 0) print('*');
		const t = F.timestamp_in(f[0], -1);
		const mmsi = Number(f[1]);
		let ship = mmsis.indexOf(mmsi);
		if (ship < 0) {
			if (mmsis.length === MAX_TRIPS) {
				print(`The maximum number of ships in the input file is bigger than ${MAX_TRIPS}`);
				return 1;
			}
			ship = mmsis.length;
			mmsis.push(mmsi);
			tripInstants.push([]);
			sogInstants.push([]);
		}
		// The coordinates are WGS84 longitude and latitude, and the timestamps
		// are in UTC
		const gs = wrapGeo(F.geogpoint_make2d(4326, Number(f[3]), Number(f[2])));
		tripInstants[ship].push(TPoint.make(gs, t));
		sogInstants[ship].push(TFloatInst.make(Number(f[4]), t));
	}
	print(`\n${numRecords} records read.\n${numNulls} incomplete records ignored.\n`);
	print(`${mmsis.length} trips read.\n`);

	const trips: TPoint[] = [];
	const sogs: TFloat[] = [];
	for (let i = 0; i < mmsis.length; i++) {
		trips.push(TSequence.make(tripInstants[i], true, true, 'Linear', true) as TPoint);
		sogs.push(TSequence.make(sogInstants[i], true, true, 'Linear', true) as TFloat);
		print(`MMSI: ${mmsis[i]}, Number of input instants: ${tripInstants[i].length}\n`);
		print(`  Trip -> Number of instants: ${trips[i].numInstants()}, ` +
			`Distance travelled ${trips[i].length(true)!.toFixed(6)}\n`);
		print(`  SOG -> Number of instants: ${sogs[i].numInstants()}, ` +
			`Time-weighted average ${sogs[i].twAvg().toFixed(6)}\n`);
	}

	// The output format of MEOS, temporal_out, as the C program writes it: the
	// asText of a spatial class is the WKT of tspatial_as_text
	const lines = ['mmsi,trip,sog'];
	for (let i = 0; i < mmsis.length; i++) {
		lines.push(`${mmsis[i]},${F.temporal_out(trips[i].ptr, 6)},${F.temporal_out(sogs[i].ptr, 6)}`);
	}
	fs.writeFileSync('data/ais_trips_new.csv', lines.join('\n') + '\n');

	printElapsed(start);
	return 0;
}
