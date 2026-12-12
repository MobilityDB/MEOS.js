// Port of meos/examples/06_berlinmod_clip.c, whose #read_communes,
// #read_brussels_region, #matrix_print and #main it mirrors: reads the
// BerlinMOD trips of data/berlinmod_trips.csv and prints, for each vehicle,
// the distance it travels in each commune of Brussels, inside and outside
// the region.

import { performance } from 'node:perf_hooks';

import * as F from '../core/functions/functions.generated.js';
import { Temporal, wrapGeo, type Geo, type TPoint } from '../core/index.js';
import { fields, print, printElapsed, records } from './common.js';

const NUM_VEHICLES = 5;
const NUM_COMMUNES = 19;

// The distance of each vehicle, then of all, in total, in each commune,
// inside and outside the region
const distance: number[][] = Array.from({ length: NUM_VEHICLES + 1 }, () =>
	new Array<number>(NUM_COMMUNES + 3).fill(0));

/** printf's %<width>d */
function d(value: number, width: number): string {
	return String(value).padStart(width);
}

/** printf's %<width>.3f */
function f3(value: number, width: number): string {
	return value.toFixed(3).padStart(width);
}

function matrixPrint(allCommunes: boolean): void {
	let buf = '';
	const shown = (j: number): boolean => allCommunes || distance[NUM_VEHICLES][j] !== 0;
	const rule = (from: number, to: number): void => {
		for (let j = from; j < to; j++) {
			if (shown(j)) buf += '---------';
		}
	};

	buf += '\n                --';
	rule(1, NUM_COMMUNES + 2);
	buf += '\n                | Communes';
	buf += '\n    --------------';
	rule(1, NUM_COMMUNES + 2);
	buf += '\nVeh | Distance | ';
	for (let j = 1; j < NUM_COMMUNES + 1; j++) {
		if (shown(j)) buf += `   ${d(j, 2)}   `;
	}
	buf += '|  Inside | Outside\n';
	rule(0, NUM_COMMUNES + 3);
	buf += '\n';
	for (let i = 0; i < NUM_VEHICLES; i++) {
		buf += ` ${d(i + 1, 2)} | ${f3(distance[i][0], 8)} |`;
		for (let j = 1; j <= NUM_COMMUNES; j++) {
			if (shown(j)) buf += ` ${f3(distance[i][j], 7)}`;
		}
		for (let j = NUM_COMMUNES + 1; j < NUM_COMMUNES + 3; j++) {
			buf += ` | ${f3(distance[i][j], 7)}`;
		}
		buf += '\n';
	}
	rule(0, NUM_COMMUNES + 3);
	buf += `\n    | ${f3(distance[NUM_VEHICLES][0], 8)} |`;
	for (let j = 1; j <= NUM_COMMUNES; j++) {
		if (shown(j)) buf += ` ${f3(distance[NUM_VEHICLES][j], 7)}`;
	}
	for (let j = NUM_COMMUNES + 1; j < NUM_COMMUNES + 3; j++) {
		if (shown(j)) buf += ` | ${f3(distance[NUM_VEHICLES][j], 7)}`;
	}
	buf += '\n';
	rule(0, NUM_COMMUNES + 3);
	buf += '\n\n';
	print(buf);
}

export function run(): number {
	const start = performance.now();

	const communes: Geo[] = [];
	for (const line of records('data/brussels_communes.csv')) {
		const f = fields(line, 4);
		if (f.length !== 4 || f.includes('')) {
			print('Commune record with missing values\n');
			return 1;
		}
		communes.push(wrapGeo(F.geom_in(f[3], -1)));
	}
	print(`${communes.length} commune records read\n`);

	const region = fields(records('data/brussels_region.csv')[0], 2);
	if (region.length !== 2 || region.includes('')) {
		print('Region record with missing values\n');
		return 1;
	}
	const brussels = wrapGeo(F.geom_in(region[1], -1));
	print('Brussels region record read\n');

	let numRecords = 0;
	print("Processing trip records (one '*' marker per trip)\n");
	for (const line of records('data/berlinmod_trips.csv')) {
		const f = fields(line, 5);
		if (f.length !== 5 || f.includes('')) {
			print('Trip record with missing values\n');
			return 1;
		}
		numRecords++;
		print('*');
		const veh = Number(f[1]) - 1;
		const trip = Temporal.fromHexWKB(f[4]) as TPoint;
		let km = trip.length(true)! / 1000;
		distance[veh][0] += km;
		distance[NUM_VEHICLES][0] += km;
		for (let i = 0; i < NUM_COMMUNES; i++) {
			const atgeom = trip.atGeom(communes[i]);
			if (atgeom !== null) {
				km = atgeom.length(true)! / 1000;
				distance[veh][i + 1] += km;
				distance[veh][NUM_COMMUNES + 1] += km;
				distance[NUM_VEHICLES][i + 1] += km;
				distance[NUM_VEHICLES][NUM_COMMUNES + 1] += km;
			}
		}
		const minusgeom = trip.minusGeom(brussels);
		if (minusgeom !== null) {
			km = minusgeom.length(true)! / 1000;
			distance[veh][NUM_COMMUNES + 2] += km;
			distance[NUM_VEHICLES][NUM_COMMUNES + 2] += km;
		}
	}
	print(`\n${numRecords} trip records read.\n\n`);
	// The argument states whether all communes, including those that have a
	// zero value, are printed
	matrixPrint(false);

	printElapsed(start);
	return 0;
}
